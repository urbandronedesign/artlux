// Things that are drawn, and own code: what a wire may join, and what the check says (plans/artlux-interactive/draw.md, code-node.md).
import { wayOut } from '../src/core.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_CODE } from '@artlux/ix-contracts';
import type { Edit, Project } from '@artlux/ix-contracts';
import { applyEdits, checkProject, copyNodes, createHistory, did, openProject, pasteNodes, pinsOfNode, saveProject, undo } from '../src/index.ts';
import { libraryPins } from '@artlux/ix-contracts';
import { broken, ok, problems, project, refused } from './help.ts';

const add = (id: string, use: string, set?: object): Edit => ({ do: 'addNode', graph: 'root', id, node: { use: `artlux/${use}@1`, at: [0, 0], ...(set && { set }) } } as Edit), wire = (from: string, to: string): Edit => ({ do: 'connect', graph: 'root', from: from.split('.') as [string, string], to: to.split('.') as [string, string] });
const nodes = ok(project(), add('box', 'box'), add('fill', 'fill-paint'), add('pbr', 'pbr-material'), add('r', 'renderer-3d'), add('sheet', 'renderer-2d'), add('circle', 'circle'), add('blur', 'blur-fx'), add('back', 'feedback-fx'), add('mix', 'blend-fx'), add('js', 'three', { Code: 'x' }), add('l', 'linear-spread'), add('lfo2', 'lfo'), add('g', 'grid-spread'));
const saw = (p: Project, node: string) => problems(p).filter(x => x.node === node).map(x => `${x.level}: ${x.text}`), PINS = '{"outputs":[{"name":"H","kind":"number"}]}';

test('each kind only into its own, and the refusal says what stands between them', () => {
  ok(nodes, wire('box.Entity', 'r.Scene'), wire('pbr.Material', 'box.Material'), wire('fill.Paint', 'circle.Paint'), wire('circle.Layer', 'sheet.Layers'), wire('box.Entity', 'table.3D Scene'), wire('r.Picture', 'blur.Picture'), wire('l.Values', 'box.Size X'), wire('g.Points', 'circle.At'));
  for (const [a, b, why] of [['fill.Paint', 'box.Material', /gives a paint; "Material" of ".*" takes a material$/], ['box.Entity', 'blur.Picture', /gives an entity;.*takes a picture\. A Renderer/], ['circle.Layer', 'r.Scene', /takes an entity/], ['r.Picture', 'r.Scene', /A Quad/], ['r.Picture', 'sheet.Layers', /DrawPicture/], ['l.Values', 'lfo2.Speed', /GetSlice/], ['box.Entity', 'lfo2.Speed', /takes a number/]] as const) refused(nodes, wire(a, b), why);
});
test('points: into CopyToPoints and into Transform of a 3D thing; elsewhere it is said what stands between', () => {
  const p = ok(nodes, add('s', 'scatter'), add('c', 'copy-to-points'), add('place', 'transform-3d'), wire('box.Entity', 's.Entities'), wire('s.Points', 'c.Points')), q = ok(p, wire('s.Points', 'box.Transform')); assert.deepEqual(problems(ok(p, wire('c.Entity', 'r.Scene'))).filter(x => x.level === 'error'), []); assert.ok(q);
  ok(p, wire('g.Points', 'c.Points')); ok(p, wire('place.Transform', 'c.Points'));
  for (const [a, b, why] of [['s.Points', 'r.Scene', /CopyToPoints between them puts a thing on each point/], ['box.Entity', 'c.Points', /A Scatter between them lays points on the thing/], ['s.Points', 'circle.At', /gives points/], ['s.Points', 'circle.Transform', /gives points/], ['s.Points', 'place.Transform In', /gives points/]] as const) refused(p, wire(a, b), why);
  const r = openProject(saveProject(p)); assert.ok(r.ok);
});
test('nothing that is drawn can stand in a channel, or be written as a value; a block may take it and give it', () => {
  refused(nodes, { do: 'setChannel', id: 'e', channel: { name: 'e', kind: 'entity', start: null, of: 'table', write: 'all' } } as never, /kind/); refused(nodes, { do: 'setInput', graph: 'root', id: 'box', name: 'Material', input: { value: { kind: 'ref', of: 'material', run: 0, node: 'pbr' } } } as never, /needs a material/);
  const p = ok(nodes, { do: 'addPart', as: 'block', part: { format: 1, id: 'things', name: 'Things', inputs: [{ name: 'M', kind: 'material' }], outputs: [{ name: 'E', kind: 'entity' }], graph: { nodes: { in: { use: 'in', at: [0, 0] }, b: { use: 'artlux/box@1', at: [0, 0] }, out: { use: 'out', at: [0, 0] } }, wires: [{ from: ['in', 'M'], to: ['b', 'Material'] }, { from: ['b', 'Entity'], to: ['out', 'E'] }] } } } as never,
    { do: 'addNode', graph: 'root', id: 'th', node: { use: 'block:things', at: [0, 0] } } as Edit, wire('pbr.Material', 'th.M'), wire('th.E', 'r.Scene')); assert.deepEqual(problems(p).filter(x => x.level === 'error'), []); const r = openProject(saveProject(p)); assert.ok(r.ok);
});
test('a list may be written into a pin that makes copies', () => { const p = ok(nodes, { do: 'setInput', graph: 'root', id: 'box', name: 'Size X', input: { value: [1, 2] } } as Edit); assert.deepEqual(saw(p, 'box'), []); refused(nodes, { do: 'setInput', graph: 'root', id: 'box', name: 'Size X', input: { value: [1, 'a'] } } as Edit, /needs a number/); });
test('a ring of pictures needs a Feedback', () => {
  const ring = (x: string) => ok(nodes, wire('mix.Picture', `${x}.Picture`), wire(`${x}.Picture`, 'mix.Picture 2')), loop = (p: Project) => problems(p).filter(x => /loop/.test(x.text)).map(x => x.text); assert.deepEqual(loop(ring('back')), []); assert.match(loop(ring('blur')).join(), /Put a Feedback/);
  assert.match(loop(ok(nodes, add('a', 'add'), add('b', 'add'), wire('a.Result', 'b.A'), wire('b.Result', 'a.A'))).join(), /Put a FrameDelay/);
  const names = loop(ok(nodes, add('who', 'relations'), add('one', 'random-item', { Kind: 'Text' }), wire('who.Things', 'one.List'), wire('one.Value', 'who.Who'))).join(); assert.match(names, /Use a second Relations with the same Table: one gives all Things, the other one is asked with Who\./); assert.doesNotMatch(names, /FrameDelay/);
});
test('ThreeJS: no code, too much code, broken pins', () => {
  assert.match(saw(ok(nodes, add('e', 'three')), 'e').join(), /^warning: .*no code yet.*double-click/); refused(nodes, { do: 'setSetting', graph: 'root', id: 'js', name: 'Code', value: 'x'.repeat(MAX_CODE + 1) }, /200001 letters, 200000 at most/); refused(nodes, { do: 'setSetting', graph: 'root', id: 'js', name: 'Pins', value: '{' }, /not JSON/);
  const p = broken(q => { q.root.nodes.e = { use: 'artlux/three@1', at: [0, 0], set: { Code: 'x'.repeat(MAX_CODE + 1), Pins: '{' } }; }), l = saw(p, 'e'); assert.equal(l.length, 2); assert.match(l.join(), /200000 at most/); assert.match(l.join(), /not JSON\. Until that is put right it has only its fixed pins/);
  assert.match(saw(ok(nodes, add('s', 'shader')), 's').join(), /no code yet/);
});
test('ThreeJS: its Space and where it is wired', () => {
  const at = (Space: string, pin: string, to: [string, string]) => broken(q => { q.root.nodes.e = { use: 'artlux/three@1', at: [0, 0], set: { Code: 'x', Space } }; q.root.nodes.t2 = { use: 'artlux/timeline@1', at: [0, 0] }; q.root.wires = q.root.wires.filter((w: { to: string[] }) => w.to[1] !== '3D Scene'); q.root.wires.push({ from: ['e', pin], to }); }), errors = (p: Project) => problems(p).filter(x => x.level === 'error').map(x => x.text);
  assert.deepEqual(errors(at('Table', 'Entity', ['table', '3D Scene'])), []); const wrong = errors(at('Table', 'Picture', ['wall', 'Picture'])).join('|'); assert.match(wrong, /makes things for the table, so it has no picture\. Set its Space to 3D or 2D/); assert.doesNotMatch(wrong, /not there/);
  assert.match(errors(at('2D', 'Entity', ['table', '3D Scene'])).join(), /makes a picture of its own.*Set its Space to Table/); assert.match(errors(at('3D', 'Picture', ['table', '3D Scene'])).join(), /takes things\. Set its Space to Table, or wire it into Background/); assert.match(errors(at('Table', 'Entity', ['wall', 'Picture'])).join(), /A Renderer between them/);
  assert.match(errors(ok(nodes, wire('r.Picture', 'table.3D Scene'))).join(), /Wire what goes into its Scene directly there/);
});
test('typing in a long code, with its check, copy and Undo, is quick', () => {
  const long = Array.from({ length: 4000 }, (_, i) => `uniform float A${i}; // line ${i}, 0 to 5 of the code`).join('\n').slice(0, MAX_CODE - 10); let h = createHistory(ok(nodes, add('s', 'shader', { Code: long }), { do: 'setSetting', graph: 'root', id: 'js', name: 'Code', value: long }, { do: 'setSetting', graph: 'root', id: 'js', name: 'Pins', value: PINS })), worst = 0, all = 0;
  for (let k = 0; k < 40; k++) { const a = performance.now(), r = applyEdits(h.now, [{ do: 'setSetting', graph: 'root', id: k % 2 ? 'js' : 's', name: 'Code', value: `${long}${k}` }], libraryPins); assert.ok(r.ok); h = did(h, r.project); checkProject(h.now, libraryPins); const ms = performance.now() - a; all += ms; if (k > 4) worst = Math.max(worst, ms); }
  const c = performance.now(), clip = copyNodes(h.now, 'root', ['js', 's']), put = pasteNodes(h.now, 'root', clip, [500, 500], libraryPins); void put; h = undo(h); const copy = performance.now() - c;
  console.log(`one key in 200,000 letters: ${(all / 40).toFixed(1)} ms, worst ${worst.toFixed(1)}; copy, paste and Undo ${copy.toFixed(1)}`); assert.ok(all / 40 < 30, `${all / 40} ms`);
});

const node = (use: string, more: object = {}) => ({ use: `artlux/${use}@1`, at: [0, 0] as [number, number], ...more }), w = (a: string, b: string) => ({ from: a.split('.') as [string, string], to: b.split('.') as [string, string] });
const hints = (nodes: object, ...wires: ReturnType<typeof w>[]) => problems(broken(q => { q.root = { nodes: nodes as never, wires }; })).filter(x => x.level === 'warning' && /show|plays once/.test(x.text)).map(x => `${x.node}: ${x.text.replace(/^"[^"]*": /, '')}`);
test('what shows nothing is said, and only where somebody looks', () => {
  const nothing = 'nothing arrives at "Picture", so it shows nothing', either = 'nothing arrives at "Picture" or "Picture 2", so it shows nothing';
  // New, with nothing behind it: left in peace.
  assert.deepEqual(hints({ f: node('blur-fx'), g: node('glow-fx'), z: node('quad'), d: node('draw-picture'), m: node('blend-fx'), t: node('timeline', { set: { Tracks: JSON.stringify({ inputs: [], tracks: [] }) } }) }, w('f.Picture', 'g.Picture')), []);
  assert.deepEqual(hints({ f: node('blur-fx'), g: node('glow-fx'), p: node('preview') }, w('f.Picture', 'g.Picture'), w('g.Picture', 'p.Picture')), [`f: ${nothing}`]);
  assert.deepEqual(hints({ z: node('quad'), d: node('draw-picture'), r: node('renderer-3d'), s: node('renderer-2d') }, w('z.Entity', 'r.Scene'), w('d.Layer', 's.Layers')), [`d: ${nothing}`, `z: ${nothing}`]);
  assert.deepEqual(hints({ m: node('blend-fx'), k: node('mask-fx'), p: node('preview'), q: node('preview') }, w('m.Picture', 'p.Picture'), w('k.Picture', 'q.Picture')), [`k: ${nothing}`, `m: ${either}`]);
  assert.deepEqual(hints({ n: node('noise-fx'), m: node('blend-fx'), p: node('preview') }, w('n.Picture', 'm.Picture 2'), w('m.Picture', 'p.Picture')), [], 'one of the two is enough');
});
test('a Timeline that will be dark says when', () => {
  const t = (clips: object[], more: object = {}) => ({ t: node('timeline', { set: { Length: 10000, Tracks: JSON.stringify({ inputs: ['A'], tracks: [{ id: 'p', name: 'P', kind: 'pictures', clips, ...more }] }) }, in: { A: { value: 'assets/a.mp4' } } }), p: node('preview') }), at = (length: number, more: object = {}) => ({ id: 'c', in: 'A', start: 0, length, ...more }), look = w('t.Picture', 'p.Picture');
  assert.deepEqual([hints(t([])), hints(t([at(500)]))], [[], []]); assert.deepEqual(hints(t([]), look), ['t: its tracks have no clip that is seen, so it shows nothing']); assert.deepEqual(hints(t([at(10000)], { hidden: true }), look), ['t: its tracks have no clip that is seen, so it shows nothing']);
  assert.deepEqual(hints(t([at(2500)]), look), ['t: after 2.5 s no clip is left, so it shows nothing until its end, at 10 s']); assert.deepEqual(hints(t([at(9999.9995)]), look), []);
  assert.match(hints(t([at(10000, { again: true, span: 100, from: 200 })]), look).join(), /starts after the end of its film: it plays once/); assert.deepEqual(hints(t([at(10000, { again: true, span: 300, from: 200 })]), look), []);
});
test('the pins of a block take a list and give one; those of a puck UI give one value', () => {
  const p = broken(q => { q.blocks.b = { format: 1, id: 'b', name: 'B', inputs: [{ name: 'X', kind: 'number' }, { name: 'P', kind: 'picture' }], outputs: [{ name: 'T', kind: 'transform' }], graph: { nodes: { in: { use: 'in', at: [0, 0] }, out: { use: 'out', at: [0, 0] } }, wires: [] } }; q.root.nodes.k = { use: 'block:b', at: [0, 0], in: { X: { value: [1, 2] } } }; q.root.nodes.l = node('linear-spread'); });
  const k = pinsOfNode(p, 'root', 'k', libraryPins)!, inside = pinsOfNode(p, 'block:b', 'in', libraryPins)!; assert.deepEqual([k.in[0]!.also, k.in[1]!.also, k.out[0]!.also, inside.out[0]!.also], [['list'], undefined, ['list'], ['list']]);
  assert.deepEqual(saw(p, 'k'), []); const q = broken(q => { q.blocks = p.blocks; q.root.nodes = { k: p.root.nodes.k!, l: p.root.nodes.l! }; q.root.wires = []; }); ok(q, wire('l.Values', 'k.X'));
});
test('a list of things where one thing goes: a Group, for GetSlice cannot pick one', () => {
  for (const kind of ['entity', 'layer'] as const) assert.match(wayOut('list', { name: 'In', kind, value: null }), /A Group/);
  for (const kind of ['number', 'transform'] as const) assert.match(wayOut('list', { name: 'In', kind, value: null }), /GetSlice/); assert.equal(wayOut('list', { name: 'In', kind: 'camera', value: null }), '');
});
test('the size of a Renderer may lay out what it draws: that is no ring', () => {
  const p = ok(nodes, add('half', 'multiply'), wire('circle.Layer', 'sheet.Layers'), wire('sheet.Width', 'half.A'), wire('half.Result', 'circle.Radius'), wire('sheet.Height', 'half.B'));
  assert.deepEqual(problems(p).filter(x => /loop/.test(x.text)), []);
});
