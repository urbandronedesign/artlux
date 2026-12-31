// What the labels say: the texts, and whose time counts for a node.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NOTE } from '../src/model.ts';
import type { Project, Run, Visit } from '@artlux/ix-contracts';
import { cardsOf, label, labelled, number, timeOf } from '../src/times.ts';
import type { Times } from '../src/times.ts';

test('the texts: nothing finer than the clock, one mark over 2 ms, and what is not there is said', () => {
  assert.deepEqual([0, 0.09, 0.1, 1.234, 9.94, 9.96, 123.4].map(number), ['< 0.1 ms', '< 0.1 ms', '0.1 ms', '1.2 ms', '9.9 ms', '10 ms', '123 ms']);
  assert.deepEqual(label('artlux/add@1', { ms: 0.31, runs: 1 }), { text: '0.3 ms' });
  assert.deepEqual(label('artlux/add@1', { ms: 3, runs: 200 }), { text: '3.0 ms ×200', slow: true });
  assert.deepEqual(label('artlux/screen@1', { ms: 0, runs: 1 }), { text: '< 0.1 ms · logic', quiet: true });
  assert.deepEqual([label('artlux/add@1', 'rests').text, label('artlux/add@1', null).text, label('artlux/add@1', undefined).text], ['rests', 'not playing', '…']);
});

test('every node of a graph shows a time: not the edges of a part, and not a note', () => {
  const node = (use: string) => ({ use, at: [0, 0] as [number, number] });
  assert.deepEqual(labelled({ nodes: { i: node('in'), o: node('out'), t: node(NOTE), a: node('artlux/add@1') }, wires: [] }, { path: 'root', id: 'w' }), ['a']);
});

const node = (use: string) => ({ use, at: [0, 0] as [number, number] }), graph = (nodes: Record<string, string>) => ({ nodes: Object.fromEntries(Object.entries(nodes).map(([k, v]) => [k, node(v)])), wires: [] });
const part = (id: string, nodes: Record<string, string>) => ({ format: 1, id, name: id, inputs: [], outputs: [], graph: graph(nodes) });
const project = { root: graph({ a: 'artlux/add@1', b: 'block:b', f: 'block:f', m: 'automata' }), blocks: { b: part('b', { x: 'artlux/add@1', in2: 'block:in' }), in: part('in', { y: 'artlux/add@1' }), f: part('f', { z: 'artlux/add@1', g: 'block:in' }), s: part('s', { w: 'artlux/add@1' }) }, pucks: {} } as unknown as Project;
const run = (id: number, part: string, node: string | null, parent: number | null, more: Partial<Run> = {}): Run => ({ id, part, node, parent, since: 0, ...more });
const visit = { runs: Object.fromEntries([run(0, 'root', null, null), run(1, 'block:b', 'b', 0), run(2, 'block:in', 'in2', 1), run(3, 'block:s', 'st', 0, { by: '0/m' })].map(r => [r.id, r])), machines: {} } as unknown as Visit;
const times: Times = new Map(Object.entries({ '0/a': 1, '0/b': 0.5, '1/x': 2, '2/y': 4, '3/w': 8, '0/f': 0.25, '0/f>block:f/z': 16, '0/f>block:f/g': 32, '0/f>block:in/y': 64 }).map(([k, ms]) => [k, { ms, runs: k.includes('>') ? 5 : 1 }]));
const of = (trail: string[], path: string, r: number, id: string) => timeOf(project, { times, visit, values: {} }, trail, path, r, id);

test('a block has the time of all in it, also deeper; an Automata that of what it plays; a frame that of all its runs', () => {
  assert.equal(of([], 'root', 0, 'a')!.ms, 1);
  assert.equal(of([], 'root', 0, 'b')!.ms, 6.5);
  assert.equal(of([], 'root', 0, 'm')!.ms, 8);
  assert.equal(of([], 'root', 0, 'f')!.ms, 112.25);
  assert.equal(of(['b'], 'block:b', 1, 'x')!.ms, 2);
  assert.equal(of(['b'], 'block:b', 1, 'in2')!.ms, 4);
});

test('in a frame: a node has the sum of its runs, and a block in it that of its nodes', () => {
  assert.deepEqual(of(['f'], 'block:f', 100_000_000, 'z'), { ms: 16, runs: 5 });
  assert.equal(of(['f'], 'block:f', 100_000_000, 'g')!.ms, 96);
});

test('what was not worked out rests', () => {
  assert.equal(of([], 'root', 0, 'nothing'), null);
});

test('the card: two pages add up, a block has all in it, and its time is never added to the processor\'s', () => {
  const gpu = cardsOf([{ card: true, nodes: [['0/a', 3], ['1/x', 1], ['2/y', null], ['0/b', null]] }, { card: true, nodes: [['0/a', 1]] }, undefined])!;
  assert.deepEqual([...gpu.nodes], [['0/a', 4], ['1/x', 1], ['2/y', null], ['0/b', null]]);
  assert.equal(cardsOf([undefined]), null);
  const f = { times, visit, values: {}, gpu }, at = (id: string) => timeOf(project, f, [], 'root', 0, id)!;
  assert.equal(at('a').gpu, 4); assert.equal(at('b').gpu, 1); assert.equal(at('m').gpu, undefined);
  assert.equal(timeOf(project, { ...f, gpu: cardsOf([{ card: true, nodes: [['0/a', null]] }]) }, [], 'root', 0, 'a')!.gpu, 'still');
  assert.equal(timeOf(project, { ...f, gpu: cardsOf([{ card: false, nodes: [['0/a', null]] }]) }, [], 'root', 0, 'a')!.gpu, 'none');
  assert.deepEqual(label('artlux/text-2d@1', { ms: 0, runs: 0, gpu: 2.1 }), { text: 'GPU 2.1 ms', slow: true });
  assert.deepEqual(label('artlux/add@1', { ms: 0.3, runs: 1, gpu: 'still' }), { text: 'GPU still · 0.3 ms' });
  assert.deepEqual(label('artlux/add@1', { ms: 0, runs: 0, gpu: 'still' }), { text: 'GPU still', quiet: true });
});

test('a layer on the table: the time of its code, and its block has it too', () => {
  const f = { times, visit, values: {}, scripts: new Map([['0/a', 1.2], ['1/x', 0.5]]) };
  assert.equal(timeOf(project, f, [], 'root', 0, 'a')!.script, 1.2); assert.equal(timeOf(project, f, [], 'root', 0, 'b')!.script, 0.5); assert.equal(timeOf(project, f, [], 'root', 0, 'm')!.script, undefined);
  assert.deepEqual(label('artlux/three-code@1', { ms: 0, runs: 1, script: 1.2, gpu: 'still' }), { text: 'script 1.2 ms · GPU in scene' });
});
