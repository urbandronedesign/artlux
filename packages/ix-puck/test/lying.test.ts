// The buttons of blocks on the table: none over another, none beyond the edge, and none moves while it is there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GraphNode, Project, Visit } from '@artlux/ix-contracts';
import { createLying } from '../src/lying.ts';
import type { Frame } from '../src/shown.ts';

const TABLE = { w: 1660, h: 934 }, B = (name: string, x = 0, y = 0): GraphNode => ({ use: 'artlux/button@1', name, at: [0, 0], set: { Place: { x, y }, 'On Page': 'Menu' } });
const project = (nodes: Record<string, GraphNode>) => ({ format: 1, name: '', root: { nodes: { t: { use: 'artlux/table@1', at: [0, 0] } }, wires: [] }, blocks: { ask: { format: 1, id: 'ask', name: 'Ask', inputs: [], outputs: [], graph: { nodes, wires: [] } } }, pucks: {}, channels: {}, room: { format: 1, outputs: {} } }) as unknown as Project;
const frame = (p: Project, runs: number[]): Frame => ({ pucks: [], visit: { pucks: {}, runs: Object.fromEntries([[0, { id: 0, part: 'root', node: null, parent: null, since: 0 }], ...runs.map(id => [id, { id, part: 'block:ask', node: 'a', parent: 0, since: 0 }])]) } as unknown as Visit, values: Object.fromEntries(runs.flatMap(r => Object.keys(p.blocks.ask!.graph.nodes).map(k => [`${r}/${k}`, {}]))) });
const apart = (l: ReturnType<ReturnType<typeof createLying>>) => { for (const a of l) { assert.ok(a.x - a.thing.w / 2 >= 0 && a.x + a.thing.w / 2 <= TABLE.w && a.y - a.thing.h / 2 >= 0 && a.y + a.thing.h / 2 <= TABLE.h, `${a.key} is on the table`); for (const b of l) assert.ok(a === b || Math.abs(a.x - b.x) >= (a.thing.w + b.thing.w) / 2 || Math.abs(a.y - b.y) >= (a.thing.h + b.thing.h) / 2, `${a.key} and ${b.key}`); } };

test('Place counts from the top left corner; without one they stand in a row in the middle', () => {
  const p = project({ yes: B('Yes'), no: B('No'), far: B('Far', 300, 200), over: B('Over', 5000, -40) }), l = createLying()(p, frame(p, [1]), TABLE), at = (n: string) => l.find(b => b.node === n)!;
  assert.deepEqual([at('far').x, at('far').y], [300, 200]); assert.equal(at('yes').y, 467); assert.equal(at('no').y, 467); assert.ok(Math.abs((at('yes').x + at('no').x) / 2 - 830) < 30); apart(l);
});
test('read from the left or the right they lie across: none over another there too, and none over the edge', () => {
  const across = (l: ReturnType<ReturnType<typeof createLying>>) => l.map(b => ({ ...b, thing: { ...b.thing, w: b.thing.h, h: b.thing.w } }));
  const p = project({ a: B('Yes, please', 1600, 40), b: B('No, thank you', 1600, 100), c: B('Perhaps', 1600, 160) }), many = project(Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`b${i}`, B(`Button ${i}`)])));
  for (const sides of [['left'], ['right'], ['left', 'right']] as const) for (const x of [p, many]) apart(across(createLying()(x, frame(x, [1]), TABLE, sides)));
  const lying = createLying(); apart(lying(p, frame(p, [1]), TABLE, ['bottom'])); apart(across(lying(p, frame(p, [1]), TABLE, ['left'])));
});
test('a text that grows: it stays where it is while there is room, and goes aside when it lies on another one or over the edge', () => {
  const p = project({ a: B('A'), b: B('B'), edge: B('E', 1640, 100), free: B('F', 400, 700) }), lying = createLying(), say = (t: string) => { const f = frame(p, [1]); return lying(p, { ...f, values: Object.fromEntries(Object.keys(f.values).map(k => [k, { Text: t }])) } as Frame, TABLE); };
  const at = (l: ReturnType<typeof say>, n: string) => { const b = l.find(b => b.node === n)!; return [b.x, b.y]; }, short = say('A'), long = say('A much longer sentence here'); apart(short); apart(long); assert.deepEqual(at(long, 'free'), at(short, 'free')); assert.notDeepEqual(at(long, 'edge'), at(short, 'edge'));
  const back = say('A'); apart(back); assert.deepEqual(back.map(b => [b.x, b.y]), long.map(b => [b.x, b.y]), 'shorter again: it stays');
});
test('a text that grows under a finger: nothing moves until the finger lifts', () => {
  const p = project({ a: B('A', 1640, 100), b: B('B') }), lying = createLying(), say = (t: string, held?: Set<string>) => { const f = frame(p, [1]); return lying(p, { ...f, values: Object.fromEntries(Object.keys(f.values).map(k => [k, { Text: t }])) } as Frame, TABLE, undefined, held).find(b => b.node === 'a')!; };
  const was = say('A').x; assert.equal(say('A much longer sentence here', new Set(['1/a'])).x, was); assert.equal(say('A much longer sentence here', new Set(['1/a'])).x, was); const after = say('A much longer sentence here'); assert.ok(after.x + after.thing.w / 2 <= TABLE.w && after.x < was);
});
test('two copies of a block: each has its own, side by side; the second stays where it is when the first ends', () => {
  const p = project({ yes: B('Yes', 300, 200), no: B('No') }), lying = createLying(), two = lying(p, frame(p, [1, 2]), TABLE); assert.equal(two.length, 4); apart(two);
  const one = lying(p, frame(p, [2]), TABLE); assert.deepEqual(one.map(b => [b.key, b.x, b.y]), two.filter(b => b.run === 2).map(b => [b.key, b.x, b.y])); assert.equal(lying(p, frame(p, [2]), TABLE), one, 'nothing new: the same list');
  apart(lying(p, frame(p, [2, 3, 4, 5, 6, 7, 8, 9]), TABLE)); assert.deepEqual(lying(p, frame(p, []), TABLE), []);
});
