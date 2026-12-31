import test from 'node:test';
import assert from 'node:assert/strict';
import type { Value } from '@artlux/ix-contracts';
import { chan, n, play, project, random, visit } from './help.ts';

const run = (List: Value[], Order = 'Smallest first', By: Value[] = []) => { const r = play(project({ a: n('sort', { set: { Order }, in: { List: { channel: 'l' }, By: { channel: 'b' } } }) }, '', { channels: { l: chan({ kind: 'list', start: List }), b: chan({ kind: 'list', start: By }) } }), visit(), [16]); return { ...(r.last.values['0/a'] as { List: Value[]; Index: number[]; Count: number }), says: r.problems.map(p => p.text) }; };
test('Sort: numbers, both ways, alike ones keep their order, an empty list', () => {
  assert.deepEqual(run([3, -1, 2.5]), { List: [-1, 2.5, 3], Index: [1, 2, 0], Count: 3, says: [] }); assert.deepEqual(run([3, 1, 3, 2], 'Largest first').Index, [0, 2, 3, 1]); assert.deepEqual(run([]), { List: [], Index: [], Count: 0, says: [] });
  assert.deepEqual(run([5, 'x', 1], 'Turn round').List, [1, 'x', 5]);
});
test('Sort: words as people sort them, the same on each PC', () => {
  assert.deepEqual(run(['Room 10', 'room 2', 'Élan', 'zoo', 'eagle', 'Emu', 'apple', '7']).List, ['7', 'apple', 'eagle', 'Élan', 'Emu', 'room 2', 'Room 10', 'zoo']);
  assert.deepEqual(run(['b', 3, 'a', 10, true]).List, [true, 3, 10, 'a', 'b'], 'numbers before words'); assert.deepEqual(run(['b', 3, 'a', 10], 'Largest first').List, [10, 3, 'b', 'a']);
});
test('Sort: By another list, such as points, and what it says when one is too short', () => {
  assert.deepEqual(run(['Ada', 'Ben', 'Cleo', 'Dan'], 'Largest first', [40, 90, 90, 10]).List, ['Ben', 'Cleo', 'Ada', 'Dan']);
  const s = run(['Ada', 'Ben', 'Cleo'], 'Smallest first', [5, 1]); assert.deepEqual(s.List, ['Ben', 'Ada', 'Cleo']); assert.match(s.says[0]!, /By has 2 values for 3 things: the others stand at the end/);
  const c = run([{ r: 1, g: 0, b: 0 }, { r: 0, g: 0, b: 0 }]); assert.deepEqual(c.Index, [0, 1]); assert.match(c.says[0]!, /wire one number for each thing into By/);
});
test('Sort: ten thousand, and Index leads back', () => {
  const r = random(5), l = Array.from({ length: 10_000 }, () => Math.floor(r() * 500)), s = run(l); assert.equal(s.Count, 10_000);
  for (let k = 0; k < l.length; k++) { assert.equal(s.List[k], l[s.Index[k]!]); if (k) assert.ok(s.List[k - 1]! < s.List[k]! || (s.List[k - 1] === s.List[k] && s.Index[k - 1]! < s.Index[k]!)); }
});
