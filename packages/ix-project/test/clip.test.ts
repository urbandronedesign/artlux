// Nodes that go from one project to another take what they need with them, and never touch what has the same name there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryPins } from '@artlux/ix-contracts';
import type { Edit, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { applyEdits, checkProject, clipFiles, copyNodes, nodeName, pasteNodes } from '../src/index.ts';
import type { Clip } from '../src/index.ts';

const empty = (): Project => ({ ...autumn(), channels: {}, pucks: {}, blocks: {}, root: { nodes: {}, wires: [] }, room: { format: 1, outputs: {} } });
const go = (p: Project, clip: Clip, path = 'root', here: { from?: string; places?: string[] } = { from: 'mine' }): Project => { const e = pasteNodes(p, path, JSON.parse(JSON.stringify(clip)), [0, 2000], libraryPins, here); assert.ok(Array.isArray(e), JSON.stringify(e)); const r = applyEdits(p, e as Edit[], libraryPins); assert.ok(r.ok, JSON.stringify(r)); return r.project; };
const all = (p: Project, path = 'root') => copyNodes(p, path, Object.keys(p.root.nodes), 'other'), errors = (p: Project) => checkProject(p, libraryPins).filter(x => x.level === 'error').map(x => x.text);
/** All that was there is there, as it was. */
const kept = (was: Project, now: Project) => { for (const k of ['channels', 'blocks', 'pucks'] as const) for (const [id, x] of Object.entries(was[k])) assert.deepEqual(now[k][id], x, id); for (const [id, x] of Object.entries(was.room.outputs)) assert.deepEqual(now.room.outputs[id], x, id); for (const [id, x] of Object.entries(was.root.nodes)) assert.deepEqual(now.root.nodes[id], x, id); };

test('a whole piece goes into an empty one, with its blocks, channels and outputs', () => {
  const p = autumn(), q = go(empty(), all(p));
  assert.deepEqual(errors(q), errors(p)); assert.equal(Object.keys(q.root.nodes).length, Object.keys(p.root.nodes).length); assert.equal(q.root.wires.length, p.root.wires.length);
  assert.deepEqual(Object.keys(q.blocks).sort(), Object.keys(p.blocks).sort()); assert.ok(Object.keys(q.channels).length);
});
test('and into itself seen from elsewhere: everything is new, but the table', () => {
  const p = autumn(), q = go(p, all(p)); kept(p, q);
  assert.equal(Object.keys(q.blocks).length, Object.keys(p.blocks).length * 2); assert.equal(Object.values(q.root.nodes).filter(n => n.use === 'artlux/table@1').length, 1);
  const names = Object.values(q.room.outputs).map(o => o.name); assert.equal(new Set(names).size, names.length); assert.equal(new Set(Object.values(q.channels).map(c => c.name)).size, Object.keys(q.channels).length);
  const old = new Set(Object.keys(p.root.nodes)); for (const [id, n] of Object.entries(q.root.nodes)) if (!old.has(id)) { assert.ok(!Object.hasOwn(p.blocks, n.use.replace('block:', '')), id); if (typeof n.set?.Output === 'string') { assert.ok(!Object.hasOwn(p.room.outputs, n.set.Output), id); if (n.name) assert.equal(n.name, q.room.outputs[n.set.Output]!.name); } }
  assert.deepEqual(errors(q), errors(p));
});
test('a new strip has no address, a new output not the id of a place that is kept', () => {
  const p = autumn(), id = Object.keys(p.room.outputs).find(o => p.room.outputs[o]!.kind === 'strip')!; p.room.outputs[id] = { ...p.room.outputs[id]!, host: '192.168.1.40' } as never;
  const q = go(empty(), all(p), 'root', { places: [id] }), s = Object.entries(q.room.outputs).find(([, o]) => o.kind === 'strip')!;
  assert.notEqual(s[0], id); assert.equal((s[1] as { host: string }).host, '');
});
test('a screen that sends NDI does not send it in the project it is copied to', () => {
  const p = autumn(), id = Object.keys(p.room.outputs).find(o => p.room.outputs[o]!.kind === 'screen')!; p.room.outputs[id] = { ...p.room.outputs[id]!, ndi: true } as never;
  const q = go(empty(), all(p)); assert.ok(Object.values(q.room.outputs).some(o => o.kind === 'screen')); assert.doesNotMatch(JSON.stringify(q.room), /ndi/);
});
test('in the same project it is the same block, channel and output; one that is gone comes back', () => {
  const p = autumn(), clip = copyNodes(p, 'root', ['quiz'], 'mine'), q = go(p, clip); assert.deepEqual(q.blocks, p.blocks);
  const { quiz: _, ...blocks } = p.blocks, gone: Project = { ...p, blocks, root: { nodes: {}, wires: [] } }; assert.deepEqual(go(gone, clip).blocks.quiz, p.blocks.quiz);
});
test('what stands around a puck gets a puck UI on the first page, and none in a block', () => {
  const p = autumn(), g = p.pucks.menu!.graph, clip = copyNodes(p, 'puck:menu', Object.keys(g.nodes), 'other'), q = go(empty(), clip);
  assert.equal(Object.keys(q.pucks).length, 1); assert.deepEqual(errors(q), []); assert.ok(Object.values(q.pucks)[0]!.graph.wires.some(w => w.to[1] === 'Puck UI'));
  assert.match((pasteNodes(p, 'block:stones', clip, [0, 0], libraryPins, { from: 'mine' }) as { reason: string }).reason, /puck UI/);
  assert.match((pasteNodes(p, 'block:stones', all(p), [0, 0], libraryPins, { from: 'mine' }) as { reason: string }).reason, /first page/);
});
test('a clip that somebody wrote never throws', () => { for (const more of [1, {}, { blocks: 1 }, { blocks: { a: {} }, pucks: {}, channels: {}, outputs: {} }]) { const r = pasteNodes(autumn(), 'root', { nodes: { a: { use: 'block:a', at: [0, 0] } }, wires: [], from: 'x', more } as never); if (Array.isArray(r)) assert.equal(applyEdits(autumn(), r, libraryPins).ok, false); else assert.ok(r.reason); } });
test('the files are named, and a node is called as its file', () => {
  const p = autumn(); assert.ok(clipFiles(all(p)).some(f => /sea\.mp4$/.test(f)));
  const word = (Font: string) => clipFiles({ nodes: { a: { use: 'artlux/text-2d@1', at: [0, 0], set: { Font } } }, wires: [], from: 'x' } as never); assert.deepEqual(word('assets/fonts/Play.ttf'), ['assets/fonts/Play.ttf']); assert.deepEqual(word('Georgia'), []);
  const n = { use: 'artlux/video-file@1', at: [0, 0] as [number, number], set: { File: 'assets/a/sea.mp4' } }; assert.equal(nodeName(p, n, 'x'), 'sea.mp4'); assert.equal(nodeName(p, { ...n, name: 'The sea' }, 'x'), 'The sea'); assert.equal(nodeName(p, { ...n, set: {} }, 'x'), 'VideoFile');
});
