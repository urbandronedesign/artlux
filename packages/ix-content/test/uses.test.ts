import assert from 'node:assert/strict';
import { test } from 'node:test';
import { libraryPins, writeTracks } from '@artlux/ix-contracts';
import type { Edit, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { applyEdits, createHistory, did, openProject, saveProject, undo } from '@artlux/ix-project';
import { missing, place, readDrag, renameContent, renameValue, useInstead, usesByFile, usesOf } from '../src/uses.ts';

const run = (p: Project, ...edits: Edit[]): Project => { const r = applyEdits(p, edits, libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); return r.project; };
const freeze = <T>(o: T): T => { if (typeof o === 'object' && o !== null && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze); } return o; };
const at: [number, number] = [0, 0];
/** A file in each place that can hold one. */
const full = (): Project => {
  const p = run(autumn(),
    { do: 'addNode', graph: 'root', id: 'hill', node: { use: 'artlux/image-file@1', at, set: { File: 'assets/a/hill.png' } } },
    { do: 'addNode', graph: 'root', id: 'kite', node: { use: 'artlux/scene-file@1', at, set: { File: 'assets/a/kite' } } },
    { do: 'addNode', graph: 'puck:menu', id: 'ring', node: { use: 'artlux/carousel@1', at, set: { 'Picture 1': 'assets/a/hill.png' } } },
    { do: 'setInput', graph: 'root', id: 'eve', name: 'Film 1', input: { value: 'assets/a/night.mp4' } } as Edit);
  p.channels.what = { name: 'film/now', kind: 'content', start: 'assets/a/night.mp4', of: 'table', write: 'all' };
  const m = p.root.nodes.logic!.machine!;
  m.states.rest!.inside = { first: 'one', states: { one: { name: 'One', at, sets: [{ channel: 'what', to: 'assets/a/night.mp4' }] } }, arrows: [] };
  m.arrows[0] = { ...m.arrows[0]!, if: { any: [{ channel: 'what', op: 'is', value: 'assets/a/night.mp4' }] } };
  m.arrows.push({ id: 'a9', from: 'rest', to: 'eve', when: { value: { all: [{ channel: 'what', op: 'is', value: 'assets/a/night.mp4' }] } } });
  return p;
};
test('every use, and nothing else', () => {
  const by = usesByFile(usesOf(full()));
  assert.deepEqual(by.get('assets/dunes.mp4')!.map(u => [u.graph, u.node, u.set]), [['root', 'dunes', 'File']]);
  assert.deepEqual(by.get('assets/a/hill.png')!.map(u => [u.graph, u.node, u.set]), [['root', 'hill', 'File'], ['puck:menu', 'ring', 'Picture 1']]);
  assert.deepEqual(by.get('assets/a/night.mp4')!.map(u => u.channel ?? u.state ?? u.arrow ?? u.in), ['what', 'Film 1', 'a1', 'a9', 'one']);
  assert.equal([...by].flatMap(([, l]) => l).length, usesOf(full()).length);
});
test('a clip is counted through the edge of a block, once for each', () => {
  const p = autumn(), use = (file: string) => usesOf(p).find(u => u.file === file)!;
  // The film stands on Film 1 of the block; inside, a Timeline without tracks plays it as one clip.
  assert.ok(use('assets/dunes.mp4').clips! >= 1, JSON.stringify(use('assets/dunes.mp4')));
  let q = run({ ...autumn(), root: { nodes: {}, wires: [] } },
    { do: 'addNode', graph: 'root', id: 'f', node: { use: 'artlux/video-file@1', at, set: { File: 'assets/f.mp4' } } }, { do: 'addNode', graph: 'root', id: 'i', node: { use: 'artlux/image-file@1', at, set: { File: 'assets/i.png' } } }, { do: 'addNode', graph: 'root', id: 'm', node: { use: 'artlux/transform-video@1', at } },
    { do: 'addNode', graph: 'root', id: 't', node: { use: 'artlux/timeline@1', at, set: { Tracks: writeTracks({ inputs: ['A', 'B', 'C'], tracks: [{ id: 'p', name: 'P', kind: 'pictures', clips: [{ id: 'c1', in: 'A', start: 0, length: 10 }, { id: 'c2', in: 'B', start: 10, length: 10 }, { id: 'c3', in: 'A', start: 20, length: 10 }] }] }) } } });
  q = run(q, { do: 'connect', graph: 'root', from: ['f', 'Film'], to: ['t', 'A'] }, { do: 'connect', graph: 'root', from: ['i', 'Picture'], to: ['m', 'Picture'] }, { do: 'connect', graph: 'root', from: ['m', 'Picture'], to: ['t', 'B'] }, { do: 'setInput', graph: 'root', id: 't', name: 'C', input: { value: 'assets/f.mp4' } });
  assert.deepEqual(usesOf(q).map(u => [u.file, u.node, u.clips]), [['assets/f.mp4', 'f', 2], ['assets/i.png', 'i', 1], ['assets/f.mp4', 't', undefined]]);
});
test('a clip is counted behind a block that passes the picture on, also when an Automata plays it', () => {
  const clips = (from: string, machine?: true): number | undefined => {
    const p: Project = { ...autumn(), blocks: { soft: { format: 1, id: 'soft', name: 'Soft', inputs: [{ name: 'Picture', kind: 'picture' }], outputs: [{ name: 'Picture', kind: 'picture' }], graph: { nodes: { in: { use: 'in', at }, out: { use: 'out', at } }, wires: [{ from: ['in', 'Picture'], to: ['out', 'Picture'] }] } } }, root: { nodes: {
      i: { use: 'artlux/image-file@1', at, set: { File: 'assets/i.png' } }, b: { use: 'block:soft', at }, ...(machine && { au: { ...autumn().root.nodes.logic!, machine: { first: 'one', states: { one: { name: 'One', at, play: 'b' } }, arrows: [] } } }),
      t: { use: 'artlux/timeline@1', at, set: { Tracks: writeTracks({ inputs: ['A'], tracks: [{ id: 'p', name: 'P', kind: 'pictures', clips: [{ id: 'c1', in: 'A', start: 0, length: 10 }] }] }) } } }, wires: [{ from: ['i', 'Picture'], to: ['b', 'Picture'] }, { from: [from, 'Picture'], to: ['t', 'A'] }] } };
    return usesOf(p).find(u => u.node === 'i')!.clips;
  };
  assert.equal(clips('b'), 1); assert.equal(clips('au', true), 1); assert.equal(clips('i'), 1);
});
test('another name: everywhere, nothing else is touched, and the same object when nothing changed', () => {
  const p = freeze(full()), n = usesOf(p).length;
  assert.equal(renameContent(p, 'assets/none.mp4', 'assets/x.mp4'), p); assert.equal(renameContent(p, 'assets/a/nig', 'assets/x'), p, 'the beginning of a name is not the name'); assert.equal(renameContent(p, 'assets/dune', 'assets/x'), p);
  const q = renameContent(p, 'assets/a/night.mp4', 'assets/b/dark.mp4'), by = usesByFile(usesOf(q));
  assert.equal(by.has('assets/a/night.mp4'), false); assert.equal(by.get('assets/b/dark.mp4')!.length, 5); assert.ok(!JSON.stringify(q).includes('night.mp4')); assert.equal(usesOf(q).length, n);
  assert.equal(q.pucks, p.pucks, 'shared'); assert.equal(q.root.nodes.dunes, p.root.nodes.dunes);
  const f = renameContent(p, 'assets/a', 'assets/pictures'); assert.ok(!JSON.stringify(f).includes('assets/a/')); assert.equal(f.root.nodes.kite!.set!.File, 'assets/pictures/kite'); assert.ok(openProject(saveProject(f)).ok);
  assert.deepEqual(renameContent(f, 'assets/pictures', 'assets/a'), p, 'and back');
});
test('Windows: other letters are the same file; a folder with a longer name is another one', () => {
  const p = autumn(); p.root.nodes.dunes!.set!.File = 'assets/A/Dunes.MP4'; p.root.nodes.sea!.set!.File = 'assets/ab/sea.mp4';
  assert.equal(renameContent(p, 'assets/a/dunes.mp4', 'assets/a/d.mp4').root.nodes.dunes!.set!.File, 'assets/a/d.mp4');
  const q = renameContent(p, 'assets/a', 'assets/c'); assert.equal(q.root.nodes.dunes!.set!.File, 'assets/c/Dunes.MP4'); assert.equal(q.root.nodes.sea, p.root.nodes.sea);
  assert.deepEqual(missing(usesOf(p), [{ file: 'assets/a/dunes.mp4' }, { file: 'assets/AB/sea.mp4' }]), ['assets/forest.mp4']);
});
test('texts that hold JSON, and what an older version left', () => {
  const p = autumn(), set = p.root.nodes.sea!.set!; set.Pins = JSON.stringify({ inputs: [{ name: 'F', value: 'assets/sea.mp4' }] }); set.Old = 'assets/sea.mp4'; set.Tracks = '{ broken assets/sea.mp4';
  const q = renameContent(p, 'assets/sea.mp4', 'assets/s.mp4').root.nodes.sea!.set!; assert.deepEqual(q, { File: 'assets/s.mp4', Pins: '{"inputs":[{"name":"F","value":"assets/s.mp4"}]}', Old: 'assets/s.mp4', Tracks: '{ broken assets/sea.mp4' });
  assert.deepEqual(usesOf(p).filter(u => u.file === 'assets/sea.mp4').map(u => u.set), ['File', 'Old']);
  p.root.nodes.sea!.set!.Tracks = JSON.stringify({ inputs: ['assets/sea.mp4'] }); assert.equal(renameContent(p, 'assets/sea.mp4', 'assets/s.mp4').root.nodes.sea!.set!.Tracks, '{"inputs":["assets/s.mp4"]}');
  assert.deepEqual(renameValue({ kind: 'film', file: 'assets/sea.mp4', time: 1 }, 'assets/sea.mp4', 'assets/s.mp4'), { kind: 'film', file: 'assets/s.mp4', time: 1 });
});
test('no step of the undo brings the old name back', () => {
  const p = autumn(); let h = did(createHistory(p), run(p, { do: 'moveNode', graph: 'root', id: 'sea', at: [5, 5] })); const f = (x: Project) => renameContent(x, 'assets/sea.mp4', 'assets/ocean.mp4');
  h = { ...h, past: h.past.map(f), now: f(h.now), future: h.future.map(f) }; h = undo(h); assert.equal(h.now.root.nodes.sea!.set!.File, 'assets/ocean.mp4'); assert.deepEqual(h.now.root.nodes.sea!.at, p.root.nodes.sea!.at);
});
test('another file in its place, as edits: the same as the new name everywhere', () => {
  const p = freeze(full()), edits = useInstead(p, 'assets/a/night.mp4', 'assets/dunes.mp4'); assert.deepEqual(run(p, ...edits), renameContent(p, 'assets/a/night.mp4', 'assets/dunes.mp4')); assert.deepEqual(useInstead(p, 'assets/none', 'assets/x'), []);
});
test('on the canvas: the right node, an id of its own, one below the other', () => {
  const p = run(autumn(), { do: 'addNode', graph: 'root', id: 'film', node: { use: 'artlux/video-file@1', at } });
  const { edits, ids } = place(p, 'root', [{ file: 'assets/x.mp4', kind: 'film' }, { file: 'assets/y.mp4', kind: 'film' }, { file: 'assets/i.png', kind: 'image' }, { file: 'assets/k', kind: 'scene' }, { from: 'ndi', source: 'PC (Cam)' }, { from: 'spout', source: 'Patch' }], [10, 20]);
  const q = run(p, ...edits); assert.equal(new Set(ids).size, 6); assert.deepEqual(ids.map(i => q.root.nodes[i]!.use.split('/')[1]), ['video-file@1', 'video-file@1', 'image-file@1', 'scene-file@1', 'ndi-receiver@1', 'spout-receiver@1']); assert.deepEqual(q.root.nodes[ids[1]!]!.at, [10, 100]); assert.equal(q.root.nodes[ids[4]!]!.set!.Source, 'PC (Cam)');
});
test('what is dropped may be anything', () => {
  assert.deepEqual(readDrag('{"items":[{"file":"assets/x.mp4","kind":"film"},{"from":"ndi","source":"A"}]}'), [{ file: 'assets/x.mp4', kind: 'film' }, { from: 'ndi', source: 'A' }]);
  for (const bad of ['', 'x', 'null', '[]', '{"items":[]}', '{"items":[null]}', '{"items":[{"file":"C:/x.mp4","kind":"film"}]}', '{"items":[{"file":"assets/x","kind":"exe"}]}', '{"items":[{"from":"tv","source":"A"}]}']) assert.equal(readDrag(bad), null, bad);
});
