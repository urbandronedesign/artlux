// The items of a menu are its outputs: written again, in another order or by another name, nothing the author wired is lost.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { itemsOf, libraryPins, renamedItems, WIDGETS } from '@artlux/ix-contracts';
import type { Edit, Project, Value } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { applyEdits, checkProject, createHistory, did, undo } from '../src/index.ts';

const G = 'puck:menu', put = (p: Project, ...edits: Edit[]): Project => { const r = applyEdits(p, edits, libraryPins); if (!r.ok) assert.fail(`${JSON.stringify(edits[r.index])}: ${r.reason}`); return r.project; };
const menu = (use: string, items: string, more: Record<string, Value> = {}): Project => put(autumn(), { do: 'addNode', graph: G, id: 'w', node: { use: `artlux/${use}@1`, name: 'W', at: [0, 900], set: { 'On Page': 'Menu', Items: items, ...more } } });
const wires = (p: Project) => p.pucks.menu!.graph.wires.filter(w => w.from[0] === 'w').map(w => `${w.from[1]}>${w.to[0]}`).sort(), items = (v: string): Edit => ({ do: 'setSetting', graph: G, id: 'w', name: 'Items', value: v }), set = (p: Project) => p.pucks.menu!.graph.nodes.w!.set!;
const wired = (use: string, more = {}) => put(menu(use, 'A\nB\nC', more), { do: 'connect', graph: G, from: ['w', 'A'], to: ['out', 'Start'] }, { do: 'connect', graph: G, from: ['w', 'C'], to: ['out', 'Start'] });

test('another name, another order, one more, one less: the wires stay with their items', () => {
  for (const use of ['radial-menu', 'button-ring', 'carousel']) {
    const p = wired(use); assert.deepEqual(wires(p), ['A>out', 'C>out']);
    assert.deepEqual(wires(put(p, items('A\nB\nSea'))), ['A>out', 'Sea>out']); assert.deepEqual(wires(put(p, items('C\nA\nB'))), ['A>out', 'C>out']); assert.deepEqual(wires(put(p, items('A\nB\nC\nD'))), ['A>out', 'C>out']); assert.deepEqual(wires(put(p, items('A\nB'))), ['A>out']); assert.deepEqual(wires(put(p, items('C\nB\nHill'))), ['C>out', 'Hill>out']);
  }
});
test('signs and pictures go with their items, and undo is one step', () => {
  const p = wired('button-ring', { 'Icon 1': 'Star', 'Icon 3': 'Map' }), q = put(p, items('C\nA\nB')); assert.equal(set(q)['Icon 1'], 'Map'); assert.equal(set(q)['Icon 2'], 'Star'); assert.equal(set(q)['Icon 3'], undefined);
  const c = put(wired('carousel', { 'Picture 2': 'assets/b.jpg' }), items('B\nA\nC')); assert.equal(set(c)['Picture 1'], 'assets/b.jpg');
  assert.deepEqual(undo(did(createHistory(p), q)).now, p);
});
test('which became which: sure, or not at all', () => {
  const to = (a: string, b: string) => Object.fromEntries(renamedItems(a.split(''), b.split('')));
  assert.deepEqual(to('ABC', 'ABC'), { A: 'A', B: 'B', C: 'C' }); assert.deepEqual(to('ABC', 'AXC'), { A: 'A', B: 'X', C: 'C' }); assert.deepEqual(to('ABC', 'XBY'), { A: 'X', B: 'B', C: 'Y' }); assert.deepEqual(to('ABC', 'CXA'), { A: 'A', B: 'X', C: 'C' }); assert.deepEqual(to('ABC', 'AXYC'), { A: 'A', C: 'C' });
});
test('what is wrong with a list, or with a channel, is said in words', () => {
  const said = (p: Project) => checkProject(p, libraryPins).filter(x => x.node === 'w').map(x => x.text).join('\n'), was = (s: string) => itemsOf(s).wrong ?? '';
  assert.match(was('A\nA'), /twice/); assert.match(was('A\nChosen'), /another output/); assert.match(was('A/B\nC'), /cannot have a \//); assert.match(was('A'), /two items/); assert.match(was('1\n2\n3\n4\n5\n6\n7\n8\n9'), /8 items/); assert.equal(was(' A \r\n\n B'), '');
  assert.equal(said(menu('radial-menu', 'A\nB')), ''); assert.match(said(menu('radial-menu', 'A\nA')), /twice/); { const p: Project = JSON.parse(JSON.stringify(menu('carousel', 'A\nB'))); p.pucks.menu!.graph.nodes.w!.set!.Channel = 'gone'; assert.match(said(p), /gone|not there/); }
  for (const use of ['toggle', 'arc-slider', 'step-ring', 'xy-pad']) { const w = (Channel?: string) => said(put(autumn(), { do: 'addNode', graph: G, id: 'w', node: { use: `artlux/${use}@1`, name: 'W', at: [0, 900], ...(Channel && { set: { Channel } }) } })); assert.match(w(), /turns no channel/); if (use === 'toggle' || use === 'xy-pad') assert.match(w('hour'), /but the channel/); else assert.equal(w('hour'), ''); }
  assert.equal(Object.keys(WIDGETS).length, 13);
});
test('drawings and paths go with their items too, each kind for itself', () => {
  const q = put(wired('button-ring', { 'Icon 1': 'Star', 'Icon File 1': 'assets/a.svg', 'Icon Path 2': 'M0 0h9' }), items('C\nA\nB')), s = set(q); assert.deepEqual([s['Icon 1'], s['Icon 2'], s['Icon File 1'], s['Icon File 2'], s['Icon Path 2'], s['Icon Path 3']], [undefined, 'Star', undefined, 'assets/a.svg', undefined, 'M0 0h9']);
});
