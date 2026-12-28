// Things on the table and an assistant: it may say which there are, uses them by name, tries them, and does not take one away.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Edit, Project } from '@artlux/ix-contracts';
import { libraryPins } from '@artlux/ix-contracts';
import { applyEdits } from '@artlux/ix-project';
import { prepare } from '../src/edit.ts';
import { search } from '../src/library.ts';
import { detail, overview } from '../src/outline.ts';
import { rehearse } from '../src/rehearse.ts';
import { simulate } from '../src/simulate.ts';
import { empty } from './help.ts';

const put = (p: Project, l: Edit[]): Project => { const r = applyEdits(p, l, libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); return r.project; };
const room = () => put(empty(), [{ do: 'setObject', id: 'stone', object: { name: 'River stone', width: 80, depth: 60 } }]);
const text = (v: unknown): string => (typeof v === 'string' ? v : JSON.stringify(v));

test('it adds and changes an object, with what it leaves out; only the author removes one', () => {
  const p = prepare(empty(), [{ do: 'setObject', object: { name: 'River stone' } }]).project; assert.deepEqual(Object.values(p.room.objects!), [{ name: 'River stone', width: 80, depth: 80 }]);
  const id = Object.keys(p.room.objects!)[0]!; assert.deepEqual(prepare(p, [{ do: 'setObject', id, object: { depth: 40 } }]).project.room.objects![id], { name: 'River stone', width: 80, depth: 40 });
  assert.throws(() => prepare(p, [{ do: 'removeObject', id }]), /author/);
});
test('a node names it by its name; a wrong one is told which there are', () => {
  const add = (Object: string) => [{ do: 'addNode', graph: 'root', id: 'look', node: { use: 'TableObject', set: { Object } } }];
  assert.equal(prepare(room(), add('River stone')).project.root.nodes.look!.set!.Object, 'stone');
  assert.throws(() => prepare(room(), add('cup')), /stone/); assert.throws(() => prepare(empty(), add('cup')), /setObject/);
});
test('it is found, and it stands in the overview', () => {
  assert.match(text(search(room(), 'a stone put on the table', 4000)), /TableObject[\s\S]*stone/); assert.match(text(overview(room(), [])), /River stone.*80 x 60 mm/); assert.match(text(detail(room(), 'room', null)), /River stone/);
});
const piece = () => put(room(), [
  { do: 'addNode', graph: 'root', id: 'look', node: { use: 'artlux/table-object@1', set: { Object: 'stone' }, at: [0, 0] } },
  { do: 'addNode', graph: 'root', id: 'logic', node: { use: 'automata', name: 'Logic', at: [300, 0], machine: { first: 'rest', states: { rest: { name: 'Rest', at: [0, 0] }, story: { name: 'Story', at: [200, 0] } }, arrows: [{ id: 'a1', from: 'rest', to: 'story', when: { word: 'placed' } }] } } },
  { do: 'connect', graph: 'root', from: ['look', 'Placed'], to: ['logic', 'placed'] }]);
test('simulate puts it down, moves it and takes it away', async () => {
  const r = text(await simulate(piece(), [{ put: 'River stone', at: [400, 300] }, { look: true }, { put: 'stone', angle: 90 }, { take: 'stone' }] as never, { maxMs: 20_000, now: () => performance.now() }));
  assert.match(r, /comes on the table/); assert.match(r, /Story/); assert.match(r, /is moved/); assert.match(r, /is taken away/);
  await assert.rejects(async () => simulate(piece(), [{ put: 'cup' }] as never, { maxMs: 20_000, now: () => performance.now() }), /stone/);
});
test('a rehearsal says when a thing on the table does nothing', async () => {
  const play = (p: Project) => rehearse(p, { maxMs: 20_000, now: () => performance.now() }), quiet = put(piece(), [{ do: 'disconnect', graph: 'root', from: ['look', 'Placed'], to: ['logic', 'placed'] }]);
  assert.ok((await play(quiet)).hints.some(h => /River stone/.test(h))); assert.ok(!(await play(piece())).hints.some(h => /River stone/.test(h)));
});
