// The things of a project that are no pucks: a file as before without them, edits, faults, and a node that is copied to another project.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { libraryPins } from '@artlux/ix-contracts';
import type { Edit, Project } from '@artlux/ix-contracts';
import { applyEdits, checkProject, openProject, saveProject } from '../src/index.ts';

const yes = (p: Project, ...l: Edit[]): Project => { const r = applyEdits(p, l, libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); return r.project; };
const no = (p: Project, ...l: Edit[]): string => { const r = applyEdits(p, l, libraryPins); assert.ok(!r.ok); return r.reason; };
const stone: Edit = { do: 'setObject', id: 'stone', object: { name: 'Stone', width: 80, depth: 60 } }, look = (Object: string): Edit => ({ do: 'addNode', graph: 'root', id: 'look', node: { use: 'artlux/table-object@1', set: { Object }, at: [0, 0] } });

test('without objects the file is as before; with them it opens the same, and the last one that goes takes the word with it', () => {
  const p = autumn(), old = saveProject(p)['room.json']!; assert.ok(!String(old).includes('objects'));
  const q = yes(p, stone), again = openProject(saveProject(q)); assert.ok(again.ok); assert.deepEqual(again.project.room.objects, { stone: { name: 'Stone', width: 80, depth: 60 } });
  assert.equal(saveProject(yes(q, { do: 'removeObject', id: 'stone' }))['room.json'], old);
});
test('what is refused', () => {
  const p = yes(autumn(), stone);
  assert.match(no(p, { ...stone, id: 'other' }), /Stone/); assert.match(no(p, { do: 'setObject', id: 'x', object: { name: '', width: 80, depth: 80 } }), /name/); assert.match(no(p, { do: 'setObject', id: 'x', object: { name: 'X', width: 2000, depth: 80 } }), /1000 mm/);
  assert.match(no(p, look('ghost')), /no object "ghost"/); assert.match(no(yes(p, look('stone')), { do: 'removeObject', id: 'stone' }), /used by/);
});
test('the check says a node without an object, and a damaged file does not open', () => {
  const p = yes(autumn(), { ...look(''), node: { use: 'artlux/table-object@1', at: [0, 0] } } as Edit); assert.ok(checkProject(p, libraryPins).some(x => x.level === 'warning' && x.node === 'look' && /no object chosen/.test(x.text)));
  assert.ok(!checkProject(yes(p, stone, { do: 'setSetting', graph: 'root', id: 'look', name: 'Object', value: 'stone' }), libraryPins).some(x => x.node === 'look'));
  const files = saveProject(yes(autumn(), stone)); assert.equal(openProject({ ...files, 'room.json': String(files['room.json']).replace(/"depth": ?60/, '"depth": "deep"') }).ok, false);
});
