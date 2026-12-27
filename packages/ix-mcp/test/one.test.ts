// makeOne: many nodes that show the same thing become one, and nothing of what is seen changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GraphNode, Project, Value } from '@artlux/ix-contracts';
import { costLines } from '../src/cost.ts';
import { Desk, empty } from './help.ts';

const n = (use: string, v: Record<string, Value> = {}, y = 0): GraphNode => ({ use: `artlux/${use}@1`, at: [0, y], in: Object.fromEntries(Object.entries(v).map(([k, value]) => [k, { value }])) });
const pin = (s: string): [string, string] => [s.slice(0, s.indexOf('.')), s.slice(s.indexOf('.') + 1)], scene = (nodes: Record<string, GraphNode>, ...wires: string[]): Project => ({ ...empty(), root: { nodes: { view: n('renderer-3d'), ...nodes }, wires: wires.map(w => { const [a, b] = w.split(' > '); return { from: pin(a!), to: pin(b!) }; }) } });
const RED = { r: 1, g: 0, b: 0 }, BLUE = { r: 0, g: 0, b: 1 }, val = (d: Desk, id: string, name: string) => (d.now.root.nodes[id]!.in![name] as { value: Value }).value;
/** Ten balls: a place each, two materials between them, every other one larger. */
const balls = (more: Record<string, GraphNode> = {}, ...wires: string[]): Project => { const nodes: Record<string, GraphNode> = { red: n('pbr-material', { Colour: RED }), blue: n('pbr-material', { Colour: BLUE }) }, l: string[] = []; for (let i = 0; i < 10; i++) { nodes[`b${i}`] = n('sphere', { Radius: 20 + i % 2 }, i * 100); nodes[`at${i}`] = n('transform-3d', { 'Translate X': i * 7 }); l.push(`at${i}.Transform > b${i}.Transform`, `${i % 2 ? 'blue' : 'red'}.Material > b${i}.Material`, `b${i}.Entity > view.Scene`); } return scene({ ...nodes, ...more }, ...l, ...wires); };

test('the line about many nodes gives the edit, and the edit keeps each place, size and colour in the same order', async () => {
  const p = balls(), own = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`m${i}`, n('pbr-material', { Colour: { ...RED, g: i / 10 } })])), { red: _r, blue: _b, ...nodes } = p.root.nodes;
  const d = new Desk({ ...p, root: { nodes: { ...nodes, ...own }, wires: p.root.wires.map(w => (w.to[1] === 'Material' ? { ...w, from: [`m${w.to[0].slice(1)}`, 'Material'] as [string, string] } : w)) } }), told = costLines(d.now, {}).find(l => l.startsWith('MANY'))!, e = JSON.parse(/\{"do":"makeOne".*?\}/.exec(told)![0]) as object;
  const t = await d.edit([e]); assert.match(t, /10 nodes are one now/); assert.deepEqual(Object.keys(d.now.root.nodes).sort(), ['at0', 'b0', 'm0', 'view']);
  assert.deepEqual([val(d, 'at0', 'Translate X'), val(d, 'b0', 'Radius')], [Array.from({ length: 10 }, (_, i) => i * 7), Array.from({ length: 10 }, (_, i) => 20 + i % 2)]); assert.deepEqual(val(d, 'm0', 'Colour'), Array.from({ length: 10 }, (_, i) => ({ ...RED, g: i / 10 })));
  assert.equal(d.now.root.wires.length, 3); assert.deepEqual(costLines(d.now, {}).filter(l => l.startsWith('MANY')), []); assert.match(await d.ok('check'), /No problem found/);
});
test('what serves others too stays as it is, and a new node takes its place here', async () => {
  const d = new Desk(balls({ box: n('box') }, 'red.Material > box.Material', 'box.Entity > view.Scene')); await d.edit([{ do: 'makeOne', nodes: ['b0'], name: 'Balls' }]);
  assert.deepEqual(val(d, 'red', 'Colour'), RED); const w = d.now.root.wires.find(x => x.to.join() === 'b0,Material')!; assert.notEqual(w.from[0], 'red'); assert.equal((val(d, w.from[0], 'Colour') as unknown[]).length, 10); assert.ok(!d.now.root.nodes.blue); assert.ok(d.now.root.wires.some(x => x.from[0] === 'red' && x.to[0] === 'box'));
});
test('named one by one only these are joined; another kind, another setting or another way out is left alone or said', async () => {
  const d = new Desk(balls({ odd: n('sphere', { Detail: 5 }), box: n('box'), loose: n('sphere') }, 'odd.Entity > view.Scene', 'box.Entity > view.Scene'));
  assert.match(await d.noEdit([{ do: 'makeOne', nodes: ['b0', 'box'] }]), /another kind of node/); assert.match(await d.noEdit([{ do: 'makeOne', nodes: ['b0', 'loose'] }]), /goes somewhere else/); assert.match(await d.noEdit([{ do: 'makeOne', nodes: ['box'] }]), /no other node can be joined/); assert.match(await d.noEdit([{ do: 'makeOne', nodes: ['nobody'] }]), /There is: view, red/);
  await d.edit([{ do: 'makeOne', nodes: ['b2', 'b3', 'b4'] }]); assert.equal(Object.keys(d.now.root.nodes).filter(k => /^b\d/.test(k)).length, 8); assert.ok(d.now.root.nodes.odd); assert.ok(d.now.root.nodes.red); assert.deepEqual(val(d, 'red', 'Colour'), RED);
});
test('a wire that all share stays one wire, and a value that plays is not frozen into a list', async () => {
  const p = balls({ lfo: n('lfo') }), wires = [...p.root.wires, ...Array.from({ length: 10 }, (_, i) => ({ from: ['lfo', 'Wave'] as [string, string], to: [`at${i}`, 'Translate Y'] as [string, string] }))], d = new Desk({ ...p, root: { ...p.root, wires } });
  await d.edit([{ do: 'makeOne', nodes: ['b0'] }]); assert.deepEqual(d.now.root.wires.filter(w => w.from[0] === 'lfo').map(w => w.to.join('.')), ['at0.Translate Y']);
  const q = balls({ lfo: n('lfo') }, 'lfo.Wave > b3.Radius'), e = new Desk(q); assert.match(await e.noEdit([{ do: 'makeOne', nodes: ['b2', 'b3'] }]), /only some of them have a wire into Radius/);
});
