// What the Timeline editor and the drops know without a window.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { libraryPins, writeTracks } from '@artlux/ix-contracts';
import type { Project, Tracks } from '@artlux/ix-contracts';
import { applyEdits } from '@artlux/ix-project';
import { dropThings } from '../src/drops.ts';
import { takeTable, tickColumn } from '../src/table-lines.ts';
import { bring, clock, contentOf, endEdit, FILM_FILE, lineAt, NDI, nextThing, putClip, snapBy, snapPoints, tickStep, timelines, tracksEdit, withSpans } from '../src/line.ts';

const T: Tracks = { inputs: ['Sea'], tracks: [{ id: 'a', name: 'A', kind: 'pictures', clips: [{ id: 'one', in: 'Sea', start: 0, length: 1000 }, { id: 'two', in: 'Sea', start: 4000, length: 1000 }] }, { id: 'b', name: 'B', kind: 'pictures', clips: [] }, { id: 'v', name: 'V', kind: 'value', min: 0, max: 1, keys: [{ id: 'k', t: 4100, v: 1 }] }] };
const piece = (): Project => ({ format: 1, name: 'P', channels: {}, pucks: {}, room: { format: 1, outputs: {} },
  blocks: { b: { name: 'Block', inputs: [], outputs: [], graph: { nodes: { tl: { use: 'artlux/timeline@1', at: [200, 0], set: { Tracks: writeTracks({ inputs: [], tracks: [] }) } } }, wires: [] } } },
  root: { nodes: { sea: { use: FILM_FILE, at: [0, 0], set: { File: 'assets/sea.mp4' } }, tl: { use: 'artlux/timeline@1', name: 'Reel', at: [240, 0], set: { Tracks: writeTracks(T) } }, x: { use: 'block:b', at: [600, 0] }, y: { use: 'block:b', at: [600, 300] } }, wires: [{ from: ['sea', 'Film'], to: ['tl', 'Sea'] }] } }) as unknown as Project;
const apply = (p: Project, e: Parameters<typeof applyEdits>[1]) => { const r = applyEdits(p, e, libraryPins); if (!r.ok) throw new Error(r.reason); return r.project; };

test('reads the same line only once, and names each Timeline', () => { const p = piece(); assert.equal(lineAt(p, 'root', 'tl'), lineAt(p, 'root', 'tl')); assert.deepEqual(timelines(p).map(x => x.name), ['Reel', 'Block › Timeline']); assert.equal(contentOf(p, 'root', [], 'tl', 'Sea').file, 'assets/sea.mp4'); });
test('its end: Ends After above 0, else Length; a wire says it only while it plays', () => {
  const p = piece(), with_ = (value: number) => apply(p, [{ do: 'setInput', graph: 'root', id: 'tl', name: 'Ends After', input: { value } }]), at = (q: Project) => lineAt(q, 'root', 'tl')!;
  assert.deepEqual([at(p).by, at(p).length, at(with_(0)).by, at(with_(7.5)).by, at(with_(7.5)).length], ['setting', 10000, 'setting', 'value', 7500]);
  const typed = with_(7.5), moved = apply(typed, [endEdit(at(typed), 'root', 'tl', 4200)!]); assert.equal(at(moved).length, 4200); assert.equal(moved.root.nodes.tl!.set!.Length, undefined, 'the setting is left alone');
  const plain = apply(p, [endEdit(at(p), 'root', 'tl', 4200)!]); assert.equal(plain.root.nodes.tl!.set!.Length, 4200);
  // The node stays the same object: only the wire is new.
  const wired = { ...p, root: { ...p.root, wires: [...p.root.wires, { from: ['sea', 'Film'], to: ['tl', 'Ends After'] }] } } as Project; assert.deepEqual([at(wired).by, at(wired).length, endEdit(at(wired), 'root', 'tl', 4200)], ['wire', 10000, null]); assert.equal(at(p).by, 'setting');
});
test('times and ticks', () => { assert.equal(clock(63450), '1:03.45'); assert.ok(tickStep(0.05) * 0.05 >= 40); });
test('the nearest thing by the arrows', () => { assert.equal(nextThing(T, 'one', 'right'), 'two'); assert.equal(nextThing(T, 'one', 'left'), 'a'); assert.equal(nextThing(T, undefined, 'right'), 'one'); });
test('snaps to the nearest edge within reach', () => { const s = snapPoints(T, 10000, 2500, new Set(['two'])); assert.deepEqual(s, [0, 1000, 2500, 4100, 10000]); assert.equal(snapBy([2450], s, 100)?.by, 50); assert.equal(snapBy([3000], s, 100), null); });
test('a clip goes where there is room', () => { const r = putClip(T, 'Sea', 4200, 500), k = r.tracks.tracks[1]!; assert.equal(k.kind === 'pictures' && k.clips[0]!.start, 4200); });
test('the length of the file is written when it begins again', () => { const t: Tracks = { ...T, tracks: [{ id: 'a', name: 'A', kind: 'pictures', clips: [{ id: 'one', in: 'Sea', start: 0, length: 9000, again: true }] }] }; const n = withSpans(t, () => 3000), k = n.tracks[0]!; assert.equal(k.kind === 'pictures' && k.clips[0]!.span, 3000); assert.equal(withSpans(n, () => 3000), n); });
test('a content that is there is used again; a new one has a node, a wire and an input', () => {
  const p = piece(), t = lineAt(p, 'root', 'tl')!.tracks!, a = bring(p, 'root', 'tl', t, { use: FILM_FILE, file: 'assets/sea.mp4' }); assert.equal(a.input, 'Sea'); assert.equal(a.edits.length, 0);
  const b = bring(p, 'root', 'tl', t, { use: NDI, source: 'CAM' }), q = apply(p, [tracksEdit('root', 'tl', b.tracks), ...b.edits]); assert.equal(contentOf(q, 'root', [], 'tl', b.input).source, 'CAM');
});
test('in a block it stands outside, beside each use', () => {
  const p = piece(), t = lineAt(p, 'block:b', 'tl')!.tracks!, b = bring(p, 'block:b', 'tl', t, { use: FILM_FILE, file: 'assets/new.mp4' }), q = apply(p, [tracksEdit('block:b', 'tl', b.tracks), ...b.edits]);
  assert.equal(Object.values(q.blocks.b!.graph.nodes).some(n => n.use === FILM_FILE), false); assert.deepEqual(q.root.wires.filter(w => w.to[0] !== 'tl').map(w => w.to[0]).sort(), ['x', 'y']); assert.equal(contentOf(q, 'block:b', ['x'], 'tl', b.input).file, 'assets/new.mp4'); assert.match(b.says!, /2 times/);
});
test('drops: a node, another file, a block', () => {
  const p = piece(), film = { file: 'assets/new.mp4', kind: 'film' as const }, go = (path: string, on: Parameters<typeof dropThings>[4], things: Parameters<typeof dropThings>[2] = [film]) => { const r = dropThings(p, path, things, [10, 500], on, libraryPins); if ('reason' in r) throw new Error(r.reason); return { ...r, p: apply(p, r.edits) }; };
  assert.equal(go('root', null, [film, { from: 'ndi', source: 'CAM' }]).ids.length, 2);
  assert.equal(go('root', { node: 'sea' }).p.root.nodes.sea!.set!.File, 'assets/new.mp4');
  const mill = { file: 'assets/mill.glb', kind: 'model' as const }, m = go('root', null, [mill]), made = m.p.root.nodes[m.ids[0]!]!; assert.equal(made.use, 'artlux/model-file@1'); assert.equal(made.set!.File, 'assets/mill.glb');
  const into = go('block:b', null, [mill]); assert.deepEqual(into.p.blocks.b!.inputs.map(i => [i.name, i.kind]), [['mill', 'entity']]); assert.equal(Object.values(into.p.root.nodes).filter(n => n.use === 'artlux/model-file@1').length, 1);
  const font = { file: 'assets/fonts/Play.ttf', kind: 'font' as const }, words = go('block:b', null, [font]); assert.equal(words.p.blocks.b!.inputs.length, 0, 'a font stays where it is let go'); assert.equal(words.p.blocks.b!.graph.nodes[words.ids[0]!]!.set!.Font, font.file); assert.equal(words.p.root, p.root);
  const inside = go('block:b', null); assert.equal(inside.p.blocks.b!.inputs.length, 1); assert.equal(inside.p.root.wires.length, 3);
  const again = dropThings(inside.p, 'block:b', [film], [0, 0], null, libraryPins); assert.ok('edits' in again && again.edits.length === 0);
});
test('an SVG drawing becomes an SVGFile, wired to the Renderer under the hand; an ImageFile keeps it as an image', () => {
  const p = apply(piece(), [{ do: 'addNode', graph: 'root', id: 'sheet', node: { use: 'artlux/renderer-2d@1', at: [900, 900] } }, { do: 'addNode', graph: 'root', id: 'photo', node: { use: 'artlux/image-file@1', at: [0, 900] } }]), tree = { file: 'assets/tree.svg', kind: 'drawing' as const };
  const go = (node: string) => { const r = dropThings(p, 'root', [tree], [0, 0], { node }, libraryPins); if ('reason' in r) throw new Error(r.reason); return { r, g: apply(p, r.edits).root }; };
  const a = go('sheet'), id = a.r.ids[0]!; assert.deepEqual([a.g.nodes[id]!.use, a.g.nodes[id]!.set], ['artlux/svg-file@1', { File: 'assets/tree.svg' }]); assert.ok(a.g.wires.some(w => w.from[0] === id && w.from[1] === 'Layer' && w.to[0] === 'sheet' && w.to[1] === 'Layers'));
  assert.equal(go('photo').g.nodes.photo!.set!.File, 'assets/tree.svg');
});
test('a table becomes a TableFile where it is let go, and its columns are ticked', async () => {
  const p = piece(), towns = { file: 'assets/towns.csv', kind: 'table' as const, columns: 'Town\nYear: number' }, r = dropThings(p, 'block:b', [towns], [0, 0], null, libraryPins); if ('reason' in r) throw new Error(r.reason);
  const q = apply(p, r.edits), made = q.blocks.b!.graph.nodes[r.ids[0]!]!; assert.deepEqual([made.use, made.set], ['artlux/table-file@1', { File: towns.file, Columns: towns.columns }]); assert.equal(q.root, p.root);
  assert.equal(tickColumn('Town\nYear: text', 'People: number'), 'Town\nYear\nPeople: number'); assert.equal(tickColumn('Town\nYear: text', 'Year: number'), 'Town', 'away, whatever kind the author gave it'); assert.equal(tickColumn(null, 'Town'), 'Town');
  const sent: unknown[] = [], api = { send: (e: unknown[]) => { sent.push(...e); } } as never, five = async () => ['A', 'B', 'C', 'D', 'E'], node = { use: 'artlux/table-file@1', at: [0, 0] as [number, number] };
  await takeTable(api, five, 'root', 'n', node, 'assets/a.csv'); assert.deepEqual(sent.splice(0).map(e => (e as { value: unknown }).value), ['assets/a.csv', 'A\nB\nC\nD']);
  await takeTable(api, five, 'root', 'n', { ...node, set: { Columns: 'Mine' } }, 'assets/b.csv'); assert.equal(sent.splice(0).length, 1, 'what the author wrote stays');
});
