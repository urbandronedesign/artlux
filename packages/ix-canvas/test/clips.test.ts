// All that the help has can be taken into a piece: into an empty one, and into one that has things of the same names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { libraryPins } from '@artlux/ix-contracts';
import type { Edit, Project } from '@artlux/ix-contracts';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { HELP, LESSONS } from '@artlux/ix-help';
import { applyEdits, checkProject, clipFiles, copyNodes, createHistory, did, graphs, pasteNodes, undo } from '@artlux/ix-project';
import type { Clip } from '@artlux/ix-project';

const empty = (): Project => ({ ...autumn(), channels: {}, pucks: {}, blocks: {}, root: { nodes: {}, wires: [] }, room: { format: 1, outputs: {} } });
const errors = (p: Project) => checkProject(p, libraryPins).filter(x => x.level === 'error').map(x => x.text), all = [...Object.entries(HELP), ...LESSONS.map(l => [l.id, l] as const)];
const paste = (p: Project, clip: Clip, key: string): Edit[] => { const e = pasteNodes(p, 'root', JSON.parse(JSON.stringify(clip)) as Clip, [0, 2000], libraryPins, { from: 'mine', places: ['wall'] }); assert.ok(Array.isArray(e), `${key}: ${JSON.stringify(e)}`); return e; };
/** What was there is there, as it was, and no old node has a new wire. */
function untouched(was: Project, now: Project, key: string): void {
  for (const k of ['channels', 'blocks', 'pucks'] as const) for (const [id, x] of Object.entries(was[k])) assert.deepEqual(now[k][id], x, `${key}: ${k} ${id}`);
  for (const [id, x] of Object.entries(was.room.outputs)) assert.deepEqual(now.room.outputs[id], x, `${key}: ${id}`);
  for (const [id, x] of Object.entries(was.root.nodes)) assert.deepEqual(now.root.nodes[id], x, `${key}: ${id}`);
  assert.deepEqual(now.root.wires.filter(w => was.root.nodes[w.to[0]] || was.root.nodes[w.from[0]]), was.root.wires, key);
}
/** Nothing new points at something of the author's, but at the one Table of the room. */
function apart(was: Project, now: Project, key: string): void {
  const text = JSON.stringify({ root: Object.entries(now.root.nodes).filter(([id]) => !was.root.nodes[id]), blocks: Object.entries(now.blocks).filter(([id]) => !was.blocks[id]), pucks: Object.entries(now.pucks).filter(([id]) => !was.pucks[id]) });
  for (const id of Object.keys(was.blocks)) assert.ok(!text.includes(`"block:${id}"`), `${key}: ${id}`);
  for (const id of Object.keys(was.pucks)) assert.ok(!text.includes(`"puck:${id}"`), `${key}: ${id}`);
  for (const id of Object.keys(was.channels)) assert.ok(!text.includes(`"channel":"${id}"`) && !text.includes(`"Channel":"${id}"`), `${key}: ${id}`);
  for (const [id, o] of Object.entries(was.room.outputs)) if (o.kind !== 'table') assert.ok(!text.includes(`"Output":"${id}"`), `${key}: ${id}`);
  for (const [id, o] of Object.entries(now.room.outputs)) if (!was.room.outputs[id]) { assert.notEqual(id, 'wall', key); if (o.kind === 'strip') assert.equal(o.host, '', key); }
}
for (const [name, piece] of [['an empty piece', empty], ['a piece that has much', autumn]] as const) test(`the whole of every patch and lesson goes into ${name}`, () => {
  assert.ok(all.length >= 60);
  for (const [key, h] of all) {
    const p = piece(), clip = copyNodes(h.project, 'root', Object.keys(h.project.root.nodes), 'help'), r = applyEdits(p, paste(p, clip, key), libraryPins);
    assert.ok(r.ok, `${key}: ${JSON.stringify(r)}`); untouched(p, r.project, key); apart(p, r.project, key);
    const had = errors(p), theirs = errors(h.project); assert.deepEqual(errors(r.project).filter(x => !had.includes(x)), theirs, key);
    assert.deepEqual(undo(did(createHistory(p), r.project)).now, p, `${key}: one undo`);
  }
});
test('and only the nodes around the one it is about', () => {
  for (const [key, h] of all) for (const g of graphs(h.project)) for (const piece of [empty, autumn]) {
    const ids = Object.keys(g.graph.nodes).filter(id => !['in', 'out'].includes(g.graph.nodes[id]!.use)); if (!ids.length) continue;
    const p = piece(), clip = copyNodes(h.project, g.path, ids, 'help'), r = applyEdits(p, paste(p, clip, `${key} ${g.path}`), libraryPins), had = errors(p);
    assert.ok(r.ok, `${key} ${g.path}: ${JSON.stringify(r)}`); untouched(p, r.project, key); apart(p, r.project, key); assert.deepEqual(errors(r.project).filter(x => !had.includes(x) && !/ends at|starts at/.test(x)), [], `${key} ${g.path}`);
  }
});
test('the files are told by name', () => { const l = LESSONS.find(l => l.id === 'film')!; assert.deepEqual(clipFiles(copyNodes(l.project, 'root', Object.keys(l.project.root.nodes), 'help')), ['assets/count.mp4']); });
