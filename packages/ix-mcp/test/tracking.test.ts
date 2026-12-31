// The assistant and the list of the nodes that hear the sensor: who may come on the floor, and what it is told. And its walls.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HEARS_SENSOR } from '@artlux/ix-contracts';
import type { Edit, Project } from '@artlux/ix-contracts';
import { libraryPins } from '@artlux/ix-contracts';
import { applyEdits } from '@artlux/ix-project';
import { people } from '../src/people.ts';
import { simulate } from '../src/simulate.ts';
import { empty } from './help.ts';

// Stands for a node that is to come: no People in the project.
const OTHER = 'artlux/hit-zone@1';
(HEARS_SENSOR as Set<string>).add(OTHER);
const put = (p: Project, l: Edit[]): Project => { const r = applyEdits(p, l, libraryPins); assert.ok(r.ok, r.ok ? '' : r.reason); return r.project; }, o = { maxMs: 20_000, now: () => performance.now() };
const add = (id: string, use: string, more = {}): Edit => ({ do: 'addNode', graph: 'root', id, node: { use, at: [0, 0], ...more } });

test('a person may come, and Idle is told that it does not notice them', async () => {
  const p = put(empty(), [add('who', OTHER), add('rest', 'artlux/idle@1')]);
  await simulate(p, [{ person: 'ana' }] as never, o);
  assert.ok(people(p).some(t => t.key === 'somebody root rest'));
});
test('a wall of the room is there and empty: who names it does not get the floor', async () => {
  const wall = { name: 'Wall', from: 'MUR', kind: 'touch' as const, screens: [], place: { by: 'numbers' as const, width: 6, height: 3, x: 0, y: 0, turn: 0 as const, mirror: false } };
  const p = put(empty(), [add('who', 'artlux/people@1', { set: { Where: 'Wall' } }), { do: 'setArea', id: 'wall', area: wall }]);
  const r = String(await simulate(p, [{ person: 'ana' }, { look: true, values: ['root/who'] }] as never, o));
  assert.match(r, /Count = 0/, r); assert.doesNotMatch(r, /no area "Wall"/, r);
});
