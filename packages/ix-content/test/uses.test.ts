import assert from 'node:assert/strict';
import { test } from 'node:test';
import { libraryPins, writeTracks } from '@artlux/ix-contracts';
import type { Edit, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { applyEdits, createHistory, did, openProject, saveProject, undo } from '@artlux/ix-project';
import { codeFiles, missing, nodeFor, pcFonts, place, readDrag, renameContent, renameValue, useFontFile, useInstead, usesByFile, usesFor, usesOf } from '../src/uses.ts';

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
  const { edits, ids } = place(p, 'root', [{ file: 'assets/x.mp4', kind: 'film' }, { file: 'assets/y.mp4', kind: 'film' }, { file: 'assets/i.png', kind: 'image' }, { file: 'assets/k', kind: 'scene' }, { file: 'assets/m.glb', kind: 'model' }, { from: 'ndi', source: 'PC (Cam)' }, { from: 'spout', source: 'Patch' }], [10, 20]);
  const q = run(p, ...edits); assert.equal(new Set(ids).size, 7); assert.deepEqual(ids.map(i => q.root.nodes[i]!.use.split('/')[1]), ['video-file@1', 'video-file@1', 'image-file@1', 'scene-file@1', 'model-file@1', 'ndi-receiver@1', 'spout-receiver@1']); assert.deepEqual(q.root.nodes[ids[1]!]!.at, [10, 100]); assert.equal(q.root.nodes[ids[5]!]!.set!.Source, 'PC (Cam)');
});
test('a 3D model of a Model is a use like the others', () => {
  const p = run(autumn(), { do: 'addNode', graph: 'root', id: 'mill', node: { use: 'artlux/model-file@1', at, set: { File: 'assets/mill.glb' } } });
  assert.deepEqual(usesByFile(usesOf(p)).get('assets/mill.glb')!.map(u => [u.node, u.set]), [['mill', 'File']]); assert.ok(missing(usesOf(p), []).includes('assets/mill.glb')); assert.ok(!missing(usesOf(p), [{ file: 'assets/Mill.glb' }]).includes('assets/mill.glb'));
  assert.equal(renameContent(p, 'assets/mill.glb', 'assets/3d/wind.glb').root.nodes.mill!.set!.File, 'assets/3d/wind.glb');
});
const text = (id: string, set: Record<string, string | boolean>): Edit => ({ do: 'addNode', graph: 'root', id, node: { use: 'artlux/text-2d@1', at, set } });
test('a font of the project is a use, a font of this PC is none', () => {
  const p = run(autumn(), text('a', { Font: 'assets/fonts/Play.ttf' }), text('b', { Font: 'Georgia' }), text('c', {})), of = (x: Project) => usesOf(x).filter(u => u.set === 'Font').map(u => [u.node, u.file]);
  assert.deepEqual(of(p), [['a', 'assets/fonts/Play.ttf']]); assert.ok(missing(usesOf(p), []).includes('assets/fonts/Play.ttf')); assert.deepEqual(of(renameContent(p, 'assets/fonts', 'assets/letters')), [['a', 'assets/letters/Play.ttf']]);
  assert.deepEqual(of(run(p, ...useInstead(p, 'assets/fonts/Play.ttf', 'assets/x.otf'))), [['a', 'assets/x.otf']]);
  const l = place(p, 'root', [{ file: 'assets/fonts/Play.ttf', kind: 'font' }], at); assert.deepEqual(l.ids, ['text']); assert.equal(run(p, ...l.edits).root.nodes.text!.set!.Font, 'assets/fonts/Play.ttf'); assert.ok(readDrag('{"items":[{"file":"assets/x.ttf","kind":"font"}]}'));
});
test('fonts of this PC: each once, a thick one for itself, and all that used it take the file', () => {
  const p = freeze(run(autumn(), text('a', { Font: 'Georgia' }), text('b', { Font: ' georgia ' }), text('c', { Font: 'Georgia', Bold: true }), text('d', { Font: 'name.ttf' }), text('e', { Font: '' }), { do: 'addNode', graph: 'block:stones', id: 'f', node: { use: 'artlux/text-2d@1', at, set: { Font: 'Georgia' } } }));
  assert.deepEqual(pcFonts(p).map(f => [f.name, f.bold, f.at.map(x => `${x.graph} ${x.node}`)]), [['Georgia', false, ['root a', 'root b', 'block:stones f']], ['Georgia', true, ['root c']]]);
  const n = run(p, ...useFontFile(p, { name: 'Georgia', bold: false, italic: false }, { file: 'assets/fonts/Georgia.ttf', bold: false, italic: false })); assert.deepEqual(pcFonts(n).map(f => f.bold), [true]); assert.equal(n.blocks.stones!.graph.nodes.f!.set!.Font, 'assets/fonts/Georgia.ttf');
  const m = run(n, ...useFontFile(n, { name: 'georgia', bold: true, italic: false }, { file: 'assets/fonts/Georgia Bold.ttf', bold: true, italic: false })); assert.deepEqual(m.root.nodes.c!.set, { Font: 'assets/fonts/Georgia Bold.ttf', Bold: false }); assert.deepEqual(pcFonts(m), []); assert.deepEqual(useFontFile(m, { name: 'Georgia', bold: false, italic: false }, { file: 'x', bold: false, italic: false }), []);
});
test('what a code names is used, and stays as it was written', () => {
  assert.deepEqual(codeFiles("a('assets/a b.png'); assets.gltf( \"x.glb\" ); assets . texture(`t/y.png`)\n// assets.gltf('assets/x.glb')\nf('my assets/no.png', `assets/${n}.png`, 'x.glb'); const u = 'assets/'"), ['assets/a b.png', 'assets/x.glb', 'assets/t/y.png']);
  const Code = "const m = await assets.gltf('mill.glb');", p = run(autumn(), { do: 'addNode', graph: 'root', id: 'it', node: { use: 'artlux/three@1', at, set: { Code } } });
  assert.deepEqual(usesByFile(usesOf(p)).get('assets/mill.glb'), [{ file: 'assets/mill.glb', graph: 'root', node: 'it', set: 'Code', code: true }]); assert.ok(!missing(usesOf(p), []).includes('assets/mill.glb')); assert.equal(renameContent(p, 'assets/mill.glb', 'assets/wind.glb'), p); assert.deepEqual(useInstead(p, 'assets/mill.glb', 'assets/wind.glb'), []);
});
test('a calibration file follows its folder, is a use, and is never looked for among the content', () => {
  const p = autumn(), id = Object.keys(p.room.outputs).find(o => p.room.outputs[o]!.kind === 'screen')!, o = p.room.outputs[id]!; p.room.outputs[id] = { ...o, calibrated: { file: 'assets/calibration/left.mpcdi', region: 'P1' } } as typeof o; freeze(p);
  const n = renameContent(p, 'assets/calibration', 'assets/walls'), c = n.room.outputs[id] as { calibrated?: unknown }; assert.deepEqual(c.calibrated, { file: 'assets/walls/left.mpcdi', region: 'P1' }); assert.equal(n.root, p.root); assert.equal(renameContent(p, 'assets/calib', 'assets/x'), p);
  assert.deepEqual(usesOf(p).filter(u => u.output).map(u => [u.output, u.file]), [[id, 'assets/calibration/left.mpcdi']]); assert.ok(!missing(usesOf(p), []).some(f => f.endsWith('.mpcdi')));
});
test('what is dropped may be anything', () => {
  assert.deepEqual(readDrag('{"items":[{"file":"assets/m.glb","kind":"model"}]}'), [{ file: 'assets/m.glb', kind: 'model' }]);
  assert.deepEqual(readDrag('{"items":[{"file":"assets/x.mp4","kind":"film"},{"from":"ndi","source":"A"}]}'), [{ file: 'assets/x.mp4', kind: 'film' }, { from: 'ndi', source: 'A' }]);
  for (const bad of ['', 'x', 'null', '[]', '{"items":[]}', '{"items":[null]}', '{"items":[{"file":"C:/x.mp4","kind":"film"}]}', '{"items":[{"file":"assets/x","kind":"exe"}]}', '{"items":[{"from":"tv","source":"A"}]}']) assert.equal(readDrag(bad), null, bad);
});
test('a calibration file that only a saved mapping names is used, and keeps its place there under another name', () => {
  const p: Project = { format: 1, name: 'P', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} }, mappings: { hall: { format: 1, id: 'hall', name: 'Hall', at: '2026-01-01T00:00:00.000Z', screens: { a: { name: 'A', width: 1, height: 1, calibrated: { file: 'assets/calibration/n.mpcdi', region: 'P' } }, b: { name: 'B', width: 1, height: 1, calibrated: true } } } } };
  assert.deepEqual(usesOf(p), [{ file: 'assets/calibration/n.mpcdi', graph: 'root', node: '', mapping: 'hall' }]); assert.deepEqual(missing(usesOf(p), []), []); assert.equal(renameContent(p, 'assets/x', 'assets/y'), p);
  assert.deepEqual(renameContent(p, 'assets/calibration', 'assets/lines').mappings!.hall!.screens.a!.calibrated, { file: 'assets/lines/n.mpcdi', region: 'P' });
});
test('a table: its node begins with columns, its file is used, and it follows a new name', () => {
  const made = nodeFor({ file: 'assets/towns.csv', kind: 'table', columns: 'Town\nYear: number' }); assert.deepEqual(made, { use: 'artlux/table-file@1', set: { File: 'assets/towns.csv', Columns: 'Town\nYear: number' } });
  const p = run(autumn(), { do: 'addNode', graph: 'root', id: 'towns', node: { ...made, at } }); assert.equal(usesByFile(usesOf(p)).get('assets/towns.csv')!.length, 1);
  assert.equal(renameContent(p, 'assets/towns.csv', 'assets/places.csv').root.nodes.towns!.set!.File, 'assets/places.csv');
});
test('a folder of pictures: each picture in it is used, the folder follows its name, and no file is missed', () => {
  const p = run(autumn(), { do: 'addNode', graph: 'root', id: 'birds', node: { use: 'artlux/picture-folder@1', at, set: { Folder: 'assets/Birds' } } }), by = usesByFile(usesOf(p)), who = (f: string) => usesFor(by, f).map(u => u.node);
  assert.deepEqual(who('assets/birds/jay.jpg'), ['birds']); for (const f of ['assets/birds/old/jay.jpg', 'assets/birds/notes.csv', 'assets/birdsong/jay.jpg', 'assets/jay.jpg']) assert.deepEqual(who(f), [], f);
  assert.ok(!missing(usesOf(p), []).includes('assets/Birds')); assert.equal(renameContent(p, 'assets/birds', 'assets/animals').root.nodes.birds!.set!.Folder, 'assets/animals'); assert.equal(renameContent(p, 'assets/birds/jay.jpg', 'assets/birds/crow.jpg'), p);
});
test('a folder and a table that come from outside: Other Folder and Other File count as uses, and follow the name', () => {
  let p = run(autumn(), { do: 'addNode', graph: 'root', id: 'birds', node: { use: 'artlux/picture-folder@1', at, in: { 'Other Folder': { value: 'assets/Birds' } } } }); p = run(p, { do: 'addNode', graph: 'root', id: 'towns', node: { use: 'artlux/table-file@1', at, in: { 'Other File': { value: 'assets/towns.csv' } } } });
  const by = usesByFile(usesOf(p)); assert.deepEqual(usesFor(by, 'assets/birds/jay.jpg').map(u => u.node), ['birds']); assert.deepEqual(usesFor(by, 'assets/towns.csv').map(u => u.node), ['towns']);
  const lost = missing(usesOf(p), []); assert.ok(!lost.includes('assets/Birds')); assert.ok(lost.includes('assets/towns.csv'));
  assert.deepEqual(renameContent(p, 'assets/birds', 'assets/animals').root.nodes.birds!.in!['Other Folder'], { value: 'assets/animals' }); assert.deepEqual(renameContent(p, 'assets/towns.csv', 'assets/places.csv').root.nodes.towns!.in!['Other File'], { value: 'assets/places.csv' });
});
