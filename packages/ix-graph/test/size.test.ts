// A Renderer as large as its screen: found through blocks, Automata and Switch, the same in the numbers and in what is drawn, and never a loop.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AS_SCREEN, freshSet } from '@artlux/ix-contracts';
import type { Drawn, Graph, GraphNode, Output, Part, Project, Run, Value } from '@artlux/ix-contracts';
import { drawn, evaluateFrame, nothingDrawn, registry, startFrame } from '../src/index.ts';
import { at, run, visit as visitOf } from './help.ts';

const node = (use: string, more: Partial<GraphNode> = {}): GraphNode => ({ use: use.includes(':') || ['in', 'out', 'automata'].includes(use) ? use : `artlux/${use}@1`, at: [0, 0], ...more });
const wires = (s: string): Graph['wires'] => s.split(';').filter(x => x.trim()).map(l => { const [a, b] = l.split('>').map(e => { const t = e.trim(), i = t.indexOf('.'); return [t.slice(0, i), t.slice(i + 1)] as [string, string]; }); return { from: a!, to: b! }; });
const screen = (name: string, width: number, height: number): Output => ({ kind: 'screen', name, width, height });
const OUT: Record<string, Output> = { a: screen('Wall 10', 1920, 1080), b: screen('Wall 2', 1080, 1920), big: screen('Wide', 7680, 1080), t: { kind: 'table', name: 'Table', widthMm: 800, heightMm: 1200 } };
const wall = (id: string) => node('screen', { set: { Output: id } }), as = (use = 'renderer-2d') => node(use, { set: { Size: AS_SCREEN } });
const block = (id: string, nodes: Record<string, GraphNode>, w: string): Part => ({ format: 1, id, name: id, inputs: [{ name: 'Picture', kind: 'picture' }], outputs: [{ name: 'Wall', kind: 'picture' }, { name: 'Wide', kind: 'number' }], graph: { nodes: { in: node('in'), out: node('out'), ...nodes }, wires: wires(w) } });
const project = (nodes: Record<string, GraphNode>, w: string, blocks: Part[] = []): Project => ({ format: 1, name: 'p', root: { nodes, wires: wires(w) }, blocks: Object.fromEntries(blocks.map(b => [b.id, b])), pucks: {}, channels: {}, room: { format: 1, outputs: OUT } });
/** All that runs at the start: each block, or the one that the first state of an Automata plays. */
function begin(p: Project) {
  const runs: Run[] = [], machines: Record<string, ReturnType<typeof at>> = {};
  const into = (g: Graph, parent: number): void => {
    const states = Object.entries(g.nodes).filter(([, x]) => x.machine), later = new Set(states.flatMap(([, x]) => Object.values(x.machine!.states).map(s => s.play)));
    const add = (id: string, by?: string) => { const part = g.nodes[id]!.use, me = runs.length + 1; runs.push(run(me, part, id, { parent, ...(by && { by }) })); into(p.blocks[part.slice(6)]!.graph, me); };
    for (const [id, x] of Object.entries(g.nodes)) if (x.use.startsWith('block:') && !later.has(id)) add(id);
    for (const [id, x] of states) { const m = x.machine!, key = `${parent}/${id}`; machines[key] = at(m.first); add(m.states[m.first]!.play!, key); }
  };
  into(p.root, 0); return visitOf(runs, { machines });
}
/** One frame, and the sizes of all Renderers in it, by place: in the picture, in the outputs, and in what the drawing core is told. */
function sizes(p: Project) {
  const visit = begin(p), r = evaluateFrame(p, registry, visit, startFrame(), { t: 16, orders: [], pucks: [], touches: [] }), found: Record<string, string> = {};
  const all = drawn(r.values, { keys: Object.keys(r.values) }, nothingDrawn(), 16).all as Map<string, Drawn>;
  for (const [key, d] of all) if ('Size' in d.set) {
    const run = visit.runs[key.split('/')[0]!]!, v = r.values[key]!, pic = v.Picture as { width: number; height: number } | null;
    if (pic) assert.deepEqual([d.set.Width, d.set.Height], [pic.width, pic.height], key);
    if ('Height' in v) { assert.equal(v.Height, 1000); assert.ok(Math.abs((v.Width as number) - 1000 * (d.set.Width as number) / (d.set.Height as number)) < 1e-9); }
    found[`${run.node === null ? '' : `${run.node}/`}${d.node}`] = `${d.set.Width as number}x${d.set.Height as number}`;
  }
  return { found, r, visit };
}
test('the first screen in the order of the Outputs, then the table, then 1920 x 1080', () => {
  assert.deepEqual(sizes(project({ r: as(), a: wall('a') }, 'r.Picture > a.Picture')).found, { r: '1920x1080' });
  assert.deepEqual(sizes(project({ r: as('renderer-3d'), a: wall('a'), b: wall('b') }, 'r.Picture > a.Picture; r.Picture > b.Picture')).found, { r: '1080x1920' }, 'Wall 2 comes before Wall 10');
  for (const use of ['shader', 'renderer-3d', 'noise-fx']) assert.deepEqual(sizes(project({ r: as(use), t: node('table', { set: { Output: 't' } }) }, 'r.Picture > t.Background')).found, { r: '1080x1620' });
  assert.deepEqual(sizes(project({ r: as(), t: node('table', { set: { Output: 't' } }), a: wall('a') }, 'r.Picture > t.Background; r.Picture > a.Picture')).found, { r: '1920x1080' });
  assert.deepEqual(sizes(project({ r: as() }, '')).found, { r: '1920x1080' }); assert.deepEqual(sizes(project({ r: as(), x: wall('gone') }, 'r.Picture > x.Picture')).found, { r: '1920x1080' });
  assert.deepEqual(sizes(project({ r: as(), x: wall('big') }, 'r.Picture > x.Picture')).found, { r: '4096x576' }, 'never larger than before, and the same shape');
});
test('Own, and a project from before: nothing is new', () => {
  assert.deepEqual(sizes(project({ r: node('renderer-2d'), s: node('renderer-3d', { set: { Width: 400, Height: 300 } }), o: node('renderer-2d', { set: { Size: 'Own', Width: 500 } }), b: wall('b') }, 'r.Picture > b.Picture')).found, { r: '1920x1080', s: '400x300', o: '500x1080' });
  assert.deepEqual(freshSet('artlux/renderer-2d@1'), { Size: AS_SCREEN }); assert.equal(freshSet('artlux/circle@1'), undefined);
});
test('through Switch, filters, a Timeline and another Renderer', () => {
  const w = 'r.Picture > s.In; s.Right > f.Picture; f.Picture > l.Picture; l.Layer > g.Layers; g.Layer > r2.Layers; r2.Picture > b.Picture';
  assert.deepEqual(sizes(project({ r: as(), s: node('switch'), f: node('blur-fx'), l: node('draw-picture'), g: node('group-2d'), r2: as(), b: wall('b') }, w)).found, { r: '1080x1920', r2: '1080x1920' });
  assert.deepEqual(sizes(project({ r: as(), t: node('timeline'), b: wall('b') }, 'r.Picture > t.Film 1; t.Picture > b.Picture')).found, { r: '1080x1920' });
  assert.deepEqual(sizes(project({ r: as(), f: node('feedback-fx'), l: node('draw-picture'), b: wall('b') }, 'r.Picture > f.Picture; f.Picture > l.Picture; l.Layer > r.Layers; r.Picture > b.Picture')).found, { r: '1080x1920' }, 'a ring of pictures ends');
});
const show = block('show', { r: as(), bar: node('rectangle'), two: node('text-2d') }, 'r.Width > bar.Width; r.Height > bar.Height; r.Width > two.Break; bar.Layer > r.Layers; two.Layer > r.Layers; r.Picture > out.Wall; r.Width > out.Wide');
test('one block before two screens has two sizes, and its layers follow, without a loop', () => {
  const p = project({ one: node('block:show'), two: node('block:show'), a: wall('a'), b: wall('b') }, 'one.Wall > a.Picture; two.Wall > b.Picture', [show]), { found, r, visit } = sizes(p);
  assert.deepEqual(found, { 'one/r': '1920x1080', 'two/r': '1080x1920' }); assert.deepEqual(r.problems, []);
  assert.deepEqual([(r.values['0/one']!.Wide as number).toFixed(1), r.values['0/two']!.Wide], ['1777.8', 562.5]);
  // Nothing is worked out again: the same objects in the next frame.
  const again = evaluateFrame(p, registry, visit, r.state, { t: 32, orders: [], pucks: [], touches: [] }); for (const k of Object.keys(r.values)) if (/\/(r|bar)$/.test(k)) assert.equal(again.values[k], r.values[k], k);
});
test('a block that a state plays, in a block, takes the screen of the Automata', () => {
  const states = { first: 's', states: { s: { name: 'S', at: [0, 0] as [number, number], play: 'it' }, z: { name: 'Z', at: [0, 0] as [number, number], play: 'later' } }, arrows: [] };
  const outer: Part = block('outer', { it: node('block:show'), later: node('block:show'), logic: node('automata', { machine: states }) }, 'logic.Wall > out.Wall');
  assert.deepEqual(sizes(project({ o: node('block:outer'), b: wall('b') }, 'o.Wall > b.Picture', [show, outer])).found, { 'it/r': '1080x1920' });
});
test('into a block: the picture goes on inside', () => {
  const pass = block('pass', { l: node('draw-picture'), r2: as() }, 'in.Picture > l.Picture; l.Layer > r2.Layers; r2.Picture > out.Wall');
  assert.deepEqual(sizes(project({ r: as(), k: node('block:pass'), b: wall('b') }, 'r.Picture > k.Picture; k.Wall > b.Picture', [pass])).found, { r: '1080x1920', 'k/r2': '1080x1920' });
});
test('another screen, another size: at once, and what does not change is kept', () => {
  const p = project({ r: as(), l: node('circle'), a: wall('a') }, 'l.Layer > r.Layers; r.Picture > a.Picture'), { r, visit } = sizes(p), q: Project = { ...p, room: { ...p.room, outputs: { ...OUT, a: screen('Wall 10', 1000, 2000) } } };
  const now = evaluateFrame(q, registry, visit, r.state, { t: 32, orders: [], pucks: [], touches: [] }); assert.equal((now.values['0/r'] as Record<string, Value>).Width, 500); assert.equal(now.values['0/l'], r.values['0/l']);
});
test('a screen that cuts a larger picture: as large as that picture', () => {
  const p = project({ r: as(), x: wall('a') }, 'r.Picture > x.Picture'); p.room.outputs = { ...OUT, a: { ...screen('Wall 10', 1920, 1080), picture: { width: 3840, height: 1080 } } as Output };
  assert.deepEqual(sizes(p).found, { r: '3840x1080' });
});
