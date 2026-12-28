// A sender in the room: its shape, the check, its name outside, and what a copy takes along.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryPins as pins, MOST_SENT, ndiNames, sentNames } from '@artlux/ix-contracts';
import type { Edit, GraphNode, Output, Project } from '@artlux/ix-contracts';
import { applyEdits, checkProject, copyNodes, makeScene, openProject, pasteNodes, saveProject } from '../src/index.ts';

const STREAM: Output = { kind: 'sender', name: 'Stream', by: 'ndi', width: 1920, height: 1080 }, FEED: Output = { kind: 'sender', name: 'Feed', by: 'spout', width: 640, height: 480 };
const empty = (): Project => ({ format: 1, name: 'Piece', root: { nodes: {}, wires: [] }, blocks: {}, pucks: {}, channels: {}, room: { format: 1, outputs: {} } });
const node = (use: string, Output?: string, name?: string): GraphNode => ({ use: `artlux/${use}@1`, at: [0, 0], ...(name && { name }), ...(Output !== undefined && { set: { Output } }) });
const put = (id: string, output: unknown): Edit => ({ do: 'setOutput', id, output: output as Output }), add = (id: string, n: GraphNode): Edit => ({ do: 'addNode', graph: 'root', id, node: n });
const yes = (p: Project, ...e: Edit[]): Project => { const r = applyEdits(p, e, pins); if (!r.ok) assert.fail(r.reason); return r.project; }, texts = (p: Project) => checkProject(p, pins).map(x => `${x.level}: ${x.text}`);

test('its shape: both ways, whole pixels up to the largest that is sent, in an edit and in a file', () => {
  const p = yes(empty(), put('stream', STREAM), put('feed', FEED), put('small', { ...STREAM, name: 'Small', width: 16, height: 16 }), put('large', { ...STREAM, name: 'Large', width: MOST_SENT, height: MOST_SENT })), files = saveProject(p), r = openProject(files);
  assert.ok(r.ok); assert.deepEqual(r.project.room, p.room); assert.deepEqual(saveProject(r.project), files);
  for (const bad of [{ by: 'syphon' }, { by: undefined }, { width: 15 }, { height: MOST_SENT + 1 }, { width: 100.5 }, { width: '1920' }, { height: undefined }]) {
    const o = { ...STREAM, ...bad }; assert.ok(!applyEdits(empty(), [put('x', o)], pins).ok, JSON.stringify(bad));
    assert.ok(!openProject({ ...saveProject(empty()), 'room.json': JSON.stringify({ format: 1, outputs: { x: o } }) }).ok, JSON.stringify(bad));
  }
});
test('the check: the right node is silent, the other way is said with the node to take', () => {
  assert.deepEqual(texts(yes(empty(), put('stream', STREAM), put('feed', FEED), add('a', node('ndi-sender', 'stream')), add('b', node('spout-sender', 'feed')))).filter(t => /cannot|needs|both/.test(t)), []);
  const wrong = texts(yes(empty(), put('stream', STREAM), put('feed', FEED), add('a', node('spout-sender', 'stream')), add('b', node('ndi-sender', 'feed')))).join('\n');
  assert.match(wrong, /error: "SpoutSender" cannot use "Stream": it sends by NDI\. Use NDISender/); assert.match(wrong, /error: "NDISender" cannot use "Feed": it sends by Spout\. Use SpoutSender/);
  assert.match(texts(yes(empty(), put('stream', STREAM), add('a', node('screen', 'stream')))).join(), /"Screen" needs a screen, but "Stream" is a sender/);
  assert.match(texts(yes(empty(), put('stream', STREAM), add('a', node('ndi-sender', 'stream', 'One')), add('b', node('ndi-sender', 'stream', 'Two')))).join(), /both send to "Stream"/);
});
test('equal names are counted for each way alone, together with the screens that go out as NDI', () => {
  const wall: Output = { kind: 'screen', name: 'Stream', width: 1920, height: 1080, ndi: true }, all = { a: STREAM, b: { ...STREAM }, c: { ...FEED, name: 'Stream' } as Output, d: wall, e: { ...wall, ndi: undefined } as unknown as Output };
  assert.deepEqual(sentNames(all, 'ndi'), { a: 'ArtLux Interactive - Stream', b: 'ArtLux Interactive - Stream 2', d: 'ArtLux Interactive - Stream 3' }); assert.deepEqual(ndiNames(all), sentNames(all, 'ndi'));
  assert.deepEqual(sentNames(all, 'spout'), { c: 'ArtLux Interactive - Stream' }); assert.deepEqual(sentNames({}, 'spout'), {});
});
test('pasted into another project it is a new sender with a name of its own; in the same project the same one is used', () => {
  const p = yes(empty(), put('stream', STREAM), add('a', node('ndi-sender', 'stream', 'Stream'))), clip = copyNodes(p, 'root', ['a'], 'one');
  const into = (q: Project, from: string) => { const r = pasteNodes(q, 'root', clip, [24, 24], pins, { from }); assert.ok(Array.isArray(r), JSON.stringify(r)); return yes(q, ...r as Edit[]); };
  const other = into(yes(empty(), put('stream', STREAM)), 'two'), made = Object.entries(other.room.outputs).find(([k]) => k !== 'stream')!, n = Object.values(other.root.nodes)[0]!;
  assert.deepEqual(made[1], { ...STREAM, name: 'Stream 2' }); assert.equal(n.set!.Output, made[0]); assert.equal(n.name, 'Stream 2', 'a node that is called as its output stays so');
  assert.deepEqual(other.room.outputs.stream, STREAM);
  assert.deepEqual(Object.keys(into(p, 'one').room.outputs), ['stream']);
});
test('a scene that is made of the first page leaves the sender in root, and calls its output by the name of the sender', () => {
  const p = yes(empty(), put('stream', STREAM), add('red', node('fill')), add('a', node('ndi-sender', 'stream')), { do: 'connect', graph: 'root', from: ['red', 'Picture'], to: ['a', 'Picture'] }), r = makeScene(p, 'House');
  assert.ok('edits' in r, JSON.stringify(r)); const q = yes(p, ...(r as { edits: Edit[] }).edits);
  assert.ok(q.root.nodes.a); assert.deepEqual(q.root.wires.filter(w => w.to[0] === 'a').map(w => w.from[1]), ['Stream']);
});
