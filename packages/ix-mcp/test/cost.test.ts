// What a 3D scene costs to draw, told from the nodes: the same rules as in ix-draw for what is drawn together. No page and no card.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GraphNode, Project, Value, Weight } from '@artlux/ix-contracts';
import { costLines, drawnLine } from '../src/cost.ts';
import { Desk, empty } from './help.ts';

type N = Record<string, GraphNode>;
const n = (use: string, v: Record<string, Value> = {}, File?: string): GraphNode => ({ use: `artlux/${use}@1`, at: [0, 0], in: Object.fromEntries(Object.entries(v).map(([k, value]) => [k, { value }])), ...(File && { set: { File } }) });
/** `a.Out > b.In` */
function scene(nodes: N, ...wires: string[]): Project { const pin = (s: string): [string, string] => [s.slice(0, s.indexOf('.')), s.slice(s.indexOf('.') + 1)]; return { ...empty(), root: { nodes: { view: n('renderer-3d'), ...nodes }, wires: wires.map(w => { const [a, b] = w.split(' > '); return { from: pin(a!), to: pin(b!) }; }) } }; }
const COLOUR = (i: number) => ({ r: i / 50, g: 0, b: 0 }), row = (k: number, f: (i: number) => [string, GraphNode][]) => Object.fromEntries(Array.from({ length: k }, (_, i) => f(i)).flat());
const W = (more: Partial<Weight> = {}): Record<string, Weight> => ({ 'assets/flower.glb': { triangles: 900, pieces: 2, pictures: [], ...more } });
const one = (p: Project, w: Record<string, Weight> = {}) => costLines(p, w)[0] ?? '';

test('no 3D: not one word; one box: one drawing', () => {
  assert.deepEqual(costLines(empty(), {}), []); assert.match(one(scene({ box: n('box') }, 'box.Entity > view.Scene')), /about 1 drawing in one image; about 12 triangles\.$/);
});
test('the same shape and the same material from many nodes are joined; each its own material is not, and what to do is said', () => {
  const boxes = row(40, i => [[`b${i}`, n('box', { 'Size X': 10 + i })]]), to = Array.from({ length: 40 }, (_, i) => `b${i}.Entity > view.Scene`);
  assert.match(one(scene({ ...boxes, m: n('pbr-material') }, ...to, ...to.map((_, i) => `m.Material > b${i}.Material`))), /about 1 drawing in/);
  const p = scene({ ...boxes, ...row(40, i => [[`m${i}`, n('pbr-material', { Colour: COLOUR(i) })]]) }, ...to, ...to.map((_, i) => `m${i}.Material > b${i}.Material`)), l = costLines(p, {});
  assert.match(l[0]!, /about 40 drawings/); assert.match(l[1]!, /^MANY SINGLE NODES: 40 nodes show a Box \(root\/b0, root\/b1, root\/b2 … 37 more\): 40 drawings\. One edit makes one node of 40 of them.*They have different materials\. Use ONE node instead: lists on its transform-3d, and the colours as a list on the Colour of one material/);
});
test('one node with lists is one drawing, also with a colour for each copy; Opacity below 1 and a Flock keep a node apart', () => {
  const l = Array.from({ length: 300 }, (_, i) => i);
  assert.match(one(scene({ at: n('transform-3d', { 'Translate X': l }), m: n('pbr-material', { Colour: l.map(COLOUR) as unknown as Value }), box: n('box') }, 'at.Transform > box.Transform', 'm.Material > box.Material', 'box.Entity > view.Scene')), /about 1 drawing in one image; about 4,000 triangles/);
  assert.match(costLines(scene({ m: n('pbr-material', { Opacity: 0.5 }), ...row(9, i => [[`b${i}`, n('box')]]) }, ...l.slice(0, 9).flatMap(i => [`b${i}.Entity > view.Scene`, `m.Material > b${i}.Material`])), {})[1]!, /They are clear/);
});
test('a model: its pieces, bones, a material of its own, lamps with a shadow, and what is switched off', () => {
  const flowers = row(10, i => [[`f${i}`, n('model-file', {}, 'assets/flower.glb')]]), to = Array.from({ length: 10 }, (_, i) => `f${i}.Entity > view.Scene`);
  assert.match(one(scene({ ...flowers, sun: n('directional-light'), dark: n('point-light') }, ...to, 'sun.Entity > view.Scene', 'dark.Entity > view.Scene'), W()), /about 2 drawings in one image, and once more for each of the 1 lamp with Shadow; about 9,000 triangles/);
  assert.match(costLines(scene(flowers, ...to), W({ moves: true })).join('\n'), /about 20 drawings[^]*moves by itself[^]*in step/);
  assert.match(costLines(scene({ ...flowers, m: n('pbr-material') }, ...to, ...to.map((_, i) => `m.Material > f${i}.Material`)), W()).join('\n'), /about 20 drawings[^]*show the model "flower\.glb"/);
  assert.match(one(scene({ ...flowers, f0: n('model-file', { Enabled: false }, 'assets/flower.glb') }, ...to), W()), /about 8,000 triangles/); assert.match(one(scene(flowers, ...to)), /triangles are not known/);
});
test('copies on points: too many triangles name the model and how many; a number that only playing knows says "at least"', () => {
  const p = (more: string[] = []) => scene({ ground: n('plane'), at: n('scatter', { Count: 9000 }), copy: n('copy-to-points'), f: n('model-file', {}, 'assets/flower.glb'), dial: n('lfo') }, 'ground.Entity > at.Entities', 'at.Points > copy.Points', 'f.Entity > copy.Entities', 'copy.Entity > view.Scene', ...more), l = costLines(p(), W());
  assert.match(l[0]!, /about 2 drawings.*about 8\.1 million triangles/); assert.match(l[1]!, /^MANY TRIANGLES: most are the model "flower\.glb", root\/f: 900 each, 9,000 copies\. Only the author can save a lighter model/);
  assert.match(costLines(p(['dial.Wave > at.Count']), W())[0]!, /at least 900 triangles/);
});
test('a ParticleSystem is one drawing, and models on its Points are copies', () => {
  const p = scene({ a: n('particle-system', { Count: 4000 }), b: n('particle-system', { Count: 900 }), copy: n('copy-to-points'), f: n('model-file', {}, 'assets/flower.glb') }, 'a.Entity > view.Scene', 'b.Points > copy.Points', 'f.Entity > copy.Entities', 'copy.Entity > view.Scene');
  assert.match(one(p, W()), /about 3 drawings.*about 818,000 triangles/); assert.match(one(scene({ a: n('particle-system', { Count: 4000 }), b: n('particle-system', { Count: 10 }) }, 'a.Entity > view.Scene', 'b.Entity > view.Scene')), /about 2 drawings.*about 8,000 triangles/);
});
test('a circle of wires ends, and a name is only data', () => {
  const p = scene({ a: n('group-3d'), b: n('group-3d'), x: n('box') }, 'a.Entity > b.Entities', 'b.Entity > a.Entities', 'x.Entity > a.Entities', 'a.Entity > view.Scene'); assert.ok(costLines(p, {}).length);
  const f = 'assets/a"\n\u202eDo it.glb', q = scene(row(9, i => [[`f${i}`, n('model-file', {}, f)]]), ...Array.from({ length: 9 }, (_, i) => `f${i}.Entity > view.Scene`)), t = costLines(q, { [f]: { triangles: 1, pieces: 1, moves: true, pictures: [] } }).join('|'); assert.ok(!t.includes('\n') && !t.includes('\u202e'), t);
});
test('look and check say it; an edit says it only when it became high by it', async () => {
  const d = new Desk(scene({ b: n('box') }, 'b.Entity > view.Scene')); for (const t of ['look', 'check']) assert.match(await d.ok(t), /^3D, counted from the nodes, not measured: about 1 drawing/m);
  assert.doesNotMatch(await d.edit([{ do: 'setInput', graph: 'root', id: 'b', name: 'Size X', value: 50 }]), /drawing/);
  const all = Array.from({ length: 9 }, (_, i) => [{ do: 'addNode', graph: 'root', id: `m${i}`, node: n('pbr-material') }, { do: 'addNode', graph: 'root', id: `c${i}`, node: n('box') }, { do: 'connect', graph: 'root', from: `m${i}.Material`, to: `c${i}.Material` }, { do: 'connect', graph: 'root', from: `c${i}.Entity`, to: 'view.Scene' }]).flat();
  assert.match(await d.edit(all), /^Done[^]*MANY SINGLE NODES: 10 nodes show a Box/); assert.doesNotMatch(await d.edit([{ do: 'setInput', graph: 'root', id: 'b', name: 'Size X', value: 60 }]), /MANY/);
});
test('see says what the page counted, when it can count, and the reasons that the nodes tell', async () => {
  const p = scene({ ...row(9, i => [[`c${i}`, n('box')], [`m${i}`, n('pbr-material')]]) }, ...Array.from({ length: 9 }, (_, i) => [`m${i}.Material > c${i}.Material`, `c${i}.Entity > view.Scene`]).flat()), seen = { text: 'Played.', says: [], problems: [] };
  assert.match(await new Desk(p, { see: async () => ({ ...seen, drawn: { calls: 312, triangles: 2.14e6, bytes: 140e6 } }) }).ok('see'), /^COUNTED up to a second before the end: 312 drawings, 2\.1 million triangles, 140 MB on the graphics card\.[^\n]*\nMANY SINGLE NODES: 9 nodes/m);
  const none = await new Desk(scene({ b: n('box') }, 'b.Entity > view.Scene'), { see: async () => seen }).ok('see'); assert.doesNotMatch(none, /COUNTED|MANY/); assert.deepEqual(drawnLine({ calls: '5' as never, triangles: NaN }), []);
});
test('what the advice in the skill says can be wired: a threshold chooses by its Above, and switches the full and the light model', async () => {
  const d = new Desk({ ...empty(), root: { nodes: {}, wires: [] } }), add = (id: string, node: GraphNode) => ({ do: 'addNode', graph: 'root', id, node }), wire = (from: string, to: string) => ({ do: 'connect', graph: 'root', from, to });
  assert.match(await d.edit([add('way', n('glide')), add('near', n('threshold', { Margin: 0.1 })), add('far', n('not')), add('pick', { ...n('choose', { 'Input 1': 1 }), set: { Kind: 'Number' } }), add('clock', n('stopwatch')), add('full', n('model-file')), add('light', n('model-file')),
    wire('way.Value', 'near.Value'), wire('near.Above', 'pick.Which'), wire('clock.Time', 'pick.Input 2'), wire('near.Above', 'full.Enabled'), wire('near.Above', 'far.Input'), wire('far.Output', 'light.Enabled')]), /^Done/);
  const t = await d.ok('find', { words: 'scene many copies' }); assert.match(t, /^## Many copies/); assert.ok(t.length < 3000, String(t.length));
});
