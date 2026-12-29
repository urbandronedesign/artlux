// Shapes and lands that are wired rightly and still do not do what was meant: the answer to the edit says so, and the edit it gives can be sent as it is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sdfHints } from '../src/sdf-hints.ts';
import { Desk, empty } from './help.ts';

const n = (id: string, use: string, more: object = {}) => ({ do: 'addNode', id, use: `artlux/${use}@1`, ...more }), w = (from: string, to: string) => ({ do: 'connect', from, to }), view = n('view', 'renderer-3d');
const made = async (l: unknown[]) => { const d = new Desk(empty()), text = await d.edit([view, ...l]); return { d, text, keys: [...sdfHints(d.now).keys()].map(k => k.split(' ')[0]) }; };
/** The edits that stand in a hint. */
const ready = (t: string): unknown[] => [...t.matchAll(/\{"do":(?:[^{}]|\{[^{}]*\})*\}/g)].map(m => JSON.parse(m[0]));
const hint = (d: Desk, key: string) => [...sdfHints(d.now)].find(([k]) => k.startsWith(key))![1];

test('two shapes without a Melt: said once, and the edit melts them', async () => {
  const { d, text, keys } = await made([n('a', 'sdf-sphere'), n('b', 'sdf-box'), n('t', 'sdf-thing'), w('a.SDF', 't.SDFs'), w('b.SDF', 't.SDFs'), w('t.Entity', 'view.Scene')]);
  assert.deepEqual(keys, ['apart']); assert.match(text, /do not melt/); assert.doesNotMatch(await d.edit([{ do: 'setInput', id: 'a', name: 'Radius', input: 50 }]), /do not melt/);
  await d.edit(ready(hint(d, 'apart'))); assert.equal(sdfHints(d.now).size, 0); assert.equal(d.now.root.wires.filter(x => x.to.join() === 'melt,SDFs').length, 2); assert.equal(d.now.root.wires.filter(x => x.to.join() === 't,SDFs').length, 1);
});
test('more shapes than one SDFThing shows; Ring and Repeat count once', async () => {
  const many = (count: number, last: unknown[]) => made([n('x', 'random-spread', { in: { Count: count } }), n('at', 'transform-3d'), n('a', 'sdf-sphere'), n('t', 'sdf-thing'), w('x.Values', 'at.Translate X'), w('at.Transform', 'a.Transform'), ...last, w('t.Entity', 'view.Scene')]);
  const over = await many(300, [w('a.SDF', 't.SDFs')]); assert.deepEqual(over.keys, ['shapes']); assert.match(over.text, /300 shapes and shows only 256/); assert.deepEqual((await many(256, [w('a.SDF', 't.SDFs')])).keys, []);
  assert.deepEqual((await many(200, [n('r', 'sdf-ring', { in: { Count: 40 } }), w('a.SDF', 'r.SDF'), w('r.SDF', 't.SDFs')])).keys, []);
  // Copies of copies.
  assert.deepEqual((await many(20, [n('all', 'sdf-transform'), w('at.Transform', 'all.Transform'), w('a.SDF', 'all.SDF'), w('all.SDF', 't.SDFs')])).keys, ['shapes']);
});
test('glass and pictures do not arrive on an SDFThing', async () => {
  const skin = (use: string, more: unknown[] = []) => made([n('a', 'sdf-sphere'), n('m', use), n('t', 'sdf-thing'), w('a.SDF', 't.SDFs'), w('m.Material', 't.Material'), w('t.Entity', 'view.Scene'), ...more]);
  assert.deepEqual((await skin('glass-material')).keys, ['skin']); assert.deepEqual((await skin('pbr-material')).keys, []); assert.match((await skin('pbr-material', [n('i', 'noise-fx'), w('i.Picture', 'm.Picture')])).text, /"Picture" of .* is left out/);
});
test('a wave into Seed is told, a counter is not', async () => {
  const seed = (use: string, out: string) => made([n('s', use), n('l', 'land'), n('x', 'world'), w(`s.${out}`, 'l.Seed'), w('l.Land', 'x.Land'), w('x.Entity', 'view.Scene')]);
  const wave = await seed('lfo', 'Wave'); assert.deepEqual(wave.keys, ['anew']); assert.match(wave.text, /counted anew/); assert.deepEqual((await seed('counter', 'Value')).keys, []);
  assert.deepEqual((await made([n('s', 'lfo'), n('l', 'land'), n('x', 'world'), w('s.Wave', 'l.Height'), w('l.Land', 'x.Land'), w('x.Entity', 'view.Scene')])).keys, []);
});
test('WorldPoint on the land before an Erode, and a Sea as in an aquarium', async () => {
  const world = (mid: string, more: unknown[] = []) => made([n('l', 'land'), n('e', mid), n('x', 'world'), n('p', 'world-point'), n('b', 'box'), w('l.Land', 'e.Land'), w('e.Land', 'x.Land'), w('l.Land', 'p.Land'), w('p.Transform', 'b.Transform'), w('b.Entity', 'view.Scene'), w('x.Entity', 'view.Scene'), ...more]);
  const float = await world('erode'); assert.deepEqual(float.keys, ['ground']); await float.d.edit(ready(hint(float.d, 'ground'))); assert.equal(sdfHints(float.d.now).size, 0); assert.deepEqual((await world('biomes')).keys, []);
  const sea = await world('biomes', [n('s', 'sea-3d'), w('s.Entity', 'view.Scene')]); assert.deepEqual(sea.keys, ['water']); await sea.d.edit(ready(hint(sea.d, 'water'))); assert.equal(sdfHints(sea.d.now).size, 0);
  assert.deepEqual((await made([n('s', 'sea-3d'), w('s.Entity', 'view.Scene')])).keys, [], 'without a World it is right');
});
test('one Scale alone: the same for the other two', async () => {
  const size = (at: unknown[]) => made([n('at', 'transform-3d', { in: { 'Translate X': 5 } }), n('a', 'sdf-sphere'), n('t', 'sdf-thing'), w('at.Transform', 'a.Transform'), w('a.SDF', 't.SDFs'), w('t.Entity', 'view.Scene'), ...at]);
  const set = await size([{ do: 'setInput', id: 'at', name: 'Scale X', input: 2 }]), wired = await size([n('g', 'lfo'), w('g.Wave', 'at.Scale X')]); for (const x of [set, wired]) { assert.deepEqual(x.keys, ['even']); await x.d.edit(ready(hint(x.d, 'even'))); assert.equal(sdfHints(x.d.now).size, 0); }
  assert.deepEqual((await size([])).keys, []);
});
test('our own recipes give no hint of these', async () => {
  const d = new Desk(empty()); for (const name of ['Drops that melt out of a pool', 'A house carved out of one stone', 'A stone with corals that grow', 'A flight over islands', 'A puck that turns the seasons']) { const one = new Desk(empty()); await one.edit([{ do: 'addRecipe', name }]); assert.deepEqual([...sdfHints(one.now).values()], [], name); } assert.equal(sdfHints(d.now).size, 0);
});
