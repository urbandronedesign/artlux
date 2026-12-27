import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readSeen } from '../src/try-page/host.ts';

test('what the page has counted: only real numbers are believed', () => {
  assert.deepEqual(readSeen({ drawn: { calls: 12, triangles: 3400, bytes: 5e6, more: 'x' } }, null).drawn, { calls: 12, triangles: 3400, bytes: 5e6 });
  assert.deepEqual(readSeen({ drawn: { calls: 0, triangles: 0, bytes: 'many' } }, null).drawn, { calls: 0, triangles: 0 });
  for (const drawn of [null, 7, 'x', [], {}, { calls: 1 }, { calls: NaN, triangles: 1 }, { calls: 1, triangles: Infinity }, { calls: -1, triangles: 1 }, { calls: '1', triangles: 1 }]) assert.equal('drawn' in readSeen({ drawn }, null), false, JSON.stringify(drawn));
});
