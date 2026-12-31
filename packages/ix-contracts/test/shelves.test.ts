// The categories of the nodes: every node has one, and there are few of them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIBRARY, MAX_SHELVES, PLACES, SHELVES } from '../src/index.ts';

/** What a person makes and is not in the library. */
const MADE = ['automata', 'new block', 'new puck', 'new channel', 'new foreach', 'new repeat'];
const all = SHELVES.flatMap(s => s.groups.flatMap(g => g.uses));

test('every node stands in exactly one group of one category', () => {
  assert.deepEqual(Object.keys(LIBRARY).filter(u => !PLACES.has(u)), [], 'these have no category: give them one in shelves.ts');
  assert.deepEqual(all.filter((u, i) => all.indexOf(u) !== i), [], 'twice');
});
test('every name in the list is a node or a thing that one makes', () => assert.deepEqual(all.filter(u => !LIBRARY[u] && !MADE.includes(u)), []));
test('few categories, and in each the names of the groups are different', () => {
  assert.ok(SHELVES.length <= MAX_SHELVES, `${SHELVES.length} categories`);
  assert.equal(new Set(SHELVES.map(s => s.name)).size, SHELVES.length);
  for (const s of SHELVES) { assert.ok(s.about && s.groups.length && s.groups.every(g => g.uses.length), s.name); assert.equal(new Set(s.groups.map(g => g.name)).size, s.groups.length, s.name); }
});
