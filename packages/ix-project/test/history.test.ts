import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryPins } from '@artlux/ix-contracts';
import type { Edit, Project } from '@artlux/ix-contracts';
import { copyNodes, createHistory, did, extractBlock, HISTORY_LIMIT, pasteNodes, redo, undo } from '../src/index.ts';
import { ok, problems, project, wire } from './help.ts';

const paste = (...args: Parameters<typeof pasteNodes>): Edit[] => { const r = pasteNodes(...args); assert.ok(Array.isArray(r), JSON.stringify(r)); return r; };
const move = (p: Project, x: number) => ok(p, { do: 'moveNode', graph: 'root', id: 'water', at: [x, 0] });

test('undo and redo give back the same objects', () => {
  const a = project(), b = move(a, 1), c = move(b, 2);
  let h = did(did(createHistory(a), b), c);
  assert.equal(did(h, c), h);
  h = undo(h); assert.equal(h.now, b);
  h = undo(h); assert.equal(h.now, a);
  assert.equal(undo(h), h);
  h = redo(h); assert.equal(h.now, b);
  h = redo(h); assert.equal(h.now, c);
  assert.equal(redo(h), h);
  h = did(undo(h), move(b, 3));
  assert.equal(h.future.length, 0);
});

test('a drag is one step, until something else happens', () => {
  const a = project(), b = move(a, 1), c = move(b, 2), d = move(c, 3);
  let h = did(createHistory(a), b, 'drag');
  h = did(h, c, 'drag');
  assert.deepEqual([h.past.length, h.now], [1, c]);
  assert.equal(undo(h).now, a);
  assert.equal(did(h, d, 'other').past.length, 2);
  assert.equal(did(h, d).past.length, 2);
  // After an undo the same key starts a new step.
  assert.equal(did(redo(undo(h)), d, 'drag').past.length, 2);
});

test('200 steps are kept', () => {
  let p = project(), h = createHistory(p);
  for (let i = 0; i < HISTORY_LIMIT + 20; i++) h = did(h, p = move(p, i));
  assert.equal(h.past.length, HISTORY_LIMIT);
  assert.equal(HISTORY_LIMIT, 200);
});

test('copy and paste', () => {
  const p = project();
  // The Automata brings the blocks it plays.
  const clip = copyNodes(p, 'root', ['logic', 'dunes']);
  assert.deepEqual(Object.keys(clip.nodes), ['day', 'dunes', 'eve', 'logic', 'quiz', 'water']);
  const q = ok(p, ...paste(p, 'root', JSON.parse(JSON.stringify(clip)), [10, 20]));
  assert.equal(Object.keys(q.root.nodes).length, Object.keys(p.root.nodes).length + 6);
  assert.deepEqual(q.root.nodes.dunes_2!.at, [10, 270]);
  assert.equal(q.root.nodes.logic_2!.machine!.states.rest!.play, 'water_2');
  assert.ok(wire(q, 'root', 'dunes_2.Film', 'day_2.Film 1'));
  assert.ok(!wire(q, 'root', 'puck.Start', 'logic_2.start'));
  // Into another graph; In and Out are never copied.
  const inner = copyNodes(p, 'block:water', ['in', 'lfo', 'mul', 'out', 'nope']);
  assert.deepEqual(Object.keys(inner.nodes), ['lfo', 'mul']);
  const r = ok(p, ...paste(p, 'block:stones', inner));
  assert.ok(wire(r, 'block:stones', 'lfo.Wave', 'mul.A'));
  assert.match((pasteNodes(p, 'block:nope', inner) as { reason: string }).reason, /no graph/);
  // A broken wire in the original does not refuse the paste.
  inner.wires.push({ from: ['lfo', 'Nope'], to: ['mul', 'B'] });
  ok(p, ...paste(p, 'root', inner));
});

const extract = (p: Project, graph: string, ids: string[], id = 'made'): Edit[] => {
  const r = extractBlock(p, graph, ids, id, 'Made', libraryPins);
  assert.ok(Array.isArray(r), JSON.stringify(r));
  return r;
};

test('extractBlock: wires at the border become pins', () => {
  const p = project(), q = ok(p, ...extract(p, 'root', ['switch', 'wall', 'switch'].filter(x => x === 'switch')));
  assert.deepEqual(q.blocks.made!.inputs, [{ name: 'In', kind: 'picture' }]);
  assert.deepEqual(q.blocks.made!.outputs.map(x => x.name), ['Left', 'Right']);
  assert.ok(wire(q, 'root', 'logic.Wall', 'made.In') && wire(q, 'root', 'made.Left', 'wall.Picture') && wire(q, 'root', 'made.Right', 'side.Picture'));
  assert.ok(wire(q, 'block:made', 'in.In', 'switch.In') && wire(q, 'block:made', 'switch.Right', 'out.Right'));
  assert.deepEqual(q.blocks.made!.graph.nodes.switch!.in, { Which: { channel: 'screen' } });
  assert.equal(q.root.nodes.switch, undefined);
  assert.deepEqual(problems(q), []);
});

test('extractBlock: an Automata with its blocks, and one source into two nodes', () => {
  const p = project(), q = ok(p, ...extract(p, 'root', ['logic', 'water', 'day', 'eve', 'quiz']));
  assert.deepEqual(q.blocks.made!.inputs.map(x => [x.name, x.kind]), [['start', 'event'], ['Film 1', 'content'], ['Film 2', 'content'], ['Film 1 2', 'content']].map(([n, k]) => [n === 'start' ? 'start 2' : n, k]));
  assert.ok(wire(q, 'root', 'sea.Film', 'made.Film 2'));
  assert.ok(wire(q, 'block:made', 'in.Film 2', 'day.Film 2') && wire(q, 'block:made', 'in.Film 2', 'eve.Film 2'));
  assert.equal(q.blocks.made!.outputs.find(x => x.name === 'Strip')!.kind, 'number');
  assert.deepEqual(problems(q).filter(x => x.level === 'error'), []);
});

test('extractBlock: refusals say why', () => {
  const p = project();
  const why = (graph: string, ids: string[], re: RegExp) => { const r = extractBlock(p, graph, ids, 'made', 'Made'); assert.ok(!Array.isArray(r)); assert.match(r.reason, re); };
  why('root', [], /Nothing/);
  why('root', ['table'], /cannot go inside/);
  why('root', ['puck'], /cannot go inside/);
  why('block:water', ['in'], /cannot go inside/);
  why('root', ['logic'], /Choose also the block/);
  why('root', ['water'], /choose its Automata/);
  why('root', ['nope'], /no node/);
  why('nope', ['a'], /no graph/);
});
