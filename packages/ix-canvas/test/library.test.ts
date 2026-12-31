// The Library without a screen: what an arrow waits for, what the lists hide, what a pin keeps when its kind changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FORMAT, libraryPins, LIBRARY } from '@artlux/ix-contracts';
import { checkProject } from '@artlux/ix-project';
import type { Edit, GraphNode, LibraryBlock, Part, Pin, Project } from '@artlux/ix-contracts';
import { applyEdits, takeBlock } from '@artlux/ix-project';
import { leaving } from '../src/model.ts';
import { findNodes, innerOf } from '../src/search.ts';
import { tryBlock } from '../src/try-block.ts';
import { readFileSync } from 'node:fs';

const part = (id: string, inputs: Pin[], outputs: Pin[], nodes: Record<string, GraphNode> = {}): Part => ({ format: FORMAT, id, name: id, inputs, outputs, graph: { nodes: { in: { use: 'in', at: [0, 0] }, out: { use: 'out', at: [400, 0] }, ...nodes }, wires: [] } });
const block = (id: string, name: string, outputs: Pin[], inputs: Pin[] = []): LibraryBlock => ({ card: { format: FORMAT, id, name, version: 1, sheet: { about: 'One sentence.' }, main: { as: 'block', id }, example: {} } as LibraryBlock['card'], code: false,
  patches: { blocks: { [id]: part(id, inputs, outputs, { x: { use: 'block:deep', at: [100, 0] } }), deep: part('deep', [], []) }, pucks: {} } });
const logic = { graph: 'root', node: 'logic' }, start = (): Project => ({ format: FORMAT, name: 'E', blocks: {}, pucks: {}, channels: {}, room: { format: FORMAT, outputs: {} }, root: { nodes: { logic: { use: 'automata', at: [0, 0], machine: { first: 's1', states: { s1: { name: 'State 1', at: [0, 0] } }, arrows: [] } } }, wires: [] } });
const go = (p: Project, ...edits: Edit[]): Project => { const r = applyEdits(p, edits, libraryPins); assert.ok(r.ok, JSON.stringify(r)); return r.project; };
const take = (p: Project, b: LibraryBlock) => { const t = takeBlock(p, b, 'artlux', { state: logic, at: [200, 0] }, libraryPins); assert.ok(!('reason' in t), JSON.stringify(t)); return { p: go(p, ...t.edits), state: t.state!, node: t.node }; };
const FINISHED: Pin = { name: 'finished', kind: 'event' }, START: Pin = { name: 'Start', kind: 'event' }, WALL: Pin = { name: 'Wall', kind: 'picture' };

test('a state has the name of its block, and the second one a name of its own', () => {
  const show = block('show', 'Show', [WALL, FINISHED]), a = take(start(), show), b = take(a.p, show), s = b.p.root.nodes.logic!.machine!.states;
  assert.deepEqual([s[a.state]!.name, s[b.state]!.name], ['Show', 'Show 2']); assert.equal(s[b.state]!.play, b.node); assert.notEqual(b.p.root.nodes[a.node]!.use, b.p.root.nodes[b.node]!.use);
});
test('an arrow waits for the end of the block, or for what the block says', () => {
  const a = take(start(), block('show', 'Show', [WALL, FINISHED])), b = take(a.p, block('call', 'Call', [WALL, START]));
  assert.deepEqual(leaving(b.p, logic, a.state, libraryPins), { when: { block: 'finished' }, wire: [] });
  const x = leaving(b.p, logic, b.state, libraryPins); assert.deepEqual(x.when, { word: 'Start' }); assert.equal(x.wire.length, 1);
  const done = go(b.p, { do: 'addArrow', machine: logic, arrow: { id: 'a', from: b.state, to: a.state, when: x.when } }, ...x.wire); assert.deepEqual(done.root.wires.filter(w => w.to[1] === 'Start'), [{ from: ['logic', 'Start'], to: ['logic', 'Start'] }]);
  assert.deepEqual(leaving(start(), logic, 's1', libraryPins), { when: { word: 'go' }, wire: [] });
});
test('the patches inside a block of the Library are not in the lists of the first page', () => {
  const { p, node } = take(start(), block('show', 'Show', [WALL, FINISHED])), use = p.root.nodes[node]!.use, inner = Object.values(p.blocks[use.slice(6)]!.graph.nodes).find(n => n.use.startsWith('block:'))!.use.slice(6);
  assert.ok(innerOf(p, 'root').has(inner)); assert.ok(!innerOf(p, use).has(inner)); assert.ok(!innerOf(p, 'root').has(use.slice(6)));
  assert.ok(!findNodes(p, 'root', LIBRARY, p.blocks[inner]!.name).some(f => f.key === `block:${inner}`));
  // Used by hand as well, it is there again.
  assert.ok(!innerOf(go(p, { do: 'addNode', graph: 'root', id: 'mine', node: { use: `block:${inner}`, at: [0, 900] } }), 'root').has(inner));
});
test('Try: played by a state, and an event has a button', () => {
  const t = tryBlock(block('show', 'Show', [WALL, FINISHED], [{ name: 'Next', kind: 'event' }]), 'artlux', libraryPins); assert.ok(!('reason' in t));
  assert.equal(t.see, 'wall'); assert.deepEqual(t.press.map(x => x.pin), ['Next']); assert.ok(t.project.root.wires.some(w => w.to[0] === 'wall'));
  const v = tryBlock(block('sum', 'Sum', [{ name: 'Value', kind: 'number' }]), 'artlux', libraryPins); assert.ok(!('reason' in v)); assert.equal(v.see, 'values'); assert.deepEqual(v.reads.map(r => r.pin.name), ['Value']);
});
test('Try: an example with any ending that the app takes as a film is played as a film', () => {
  const list = /film: \[([^\]]*)\]/.exec(readFileSync(new URL('../../../src/interactive/preload/bridge.ts', import.meta.url), 'utf8'))![1]!, films = [...list.matchAll(/'(\w+)'/g)].map(m => m[1]!);
  assert.ok(films.includes('m4v'), list);
  for (const end of films) {
    const b = block('show', 'Show', [WALL], [{ name: 'Film', kind: 'content' }]); b.card.example = { Film: `examples/clip.${end}` };
    const t = tryBlock(b, 'artlux', libraryPins); assert.ok(!('reason' in t)); assert.equal(t.project.root.nodes['file0']?.use, 'artlux/video-file@1', end);
  }
});
test('Try of a block for a floor has the node People beside it, wired to what it asks for', () => {
  const b = block('feet', 'Feet', [], [{ name: 'Points', kind: 'point' }, { name: 'Ids', kind: 'list' }, { name: 'Count', kind: 'number' }]);
  b.card.sheet.needs = ['people'];
  const t = tryBlock(b, 'artlux', libraryPins); assert.ok(!('reason' in t));
  assert.deepEqual(t.project.root.wires.filter(w => w.from[0] === 'people').map(w => w.to[1]).sort(), ['Count', 'Ids', 'Points']);
});
