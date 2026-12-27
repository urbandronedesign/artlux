// Nearest: on which thing a puck or a finger is, said by name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Value } from '@artlux/ix-contracts';
import { NEAREST_CODE } from '../src/nearest.ts';

const update = NEAREST_CODE['artlux/nearest@1']!.update as unknown as (ctx: object, i: Record<string, Value>) => { out: Record<string, any>; problem?: string };
const places = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 100 }], ask = (At: Value, more: Record<string, Value> = {}) => { const r = update({}, { At, Places: places as unknown as Value, Names: 'Hen\nCow\nPig', Reach: 0, Enabled: true, ...more }); return { ...r.out, says: r.problem } as Record<string, any>; };

test('one place gives one answer, a list gives a list in the same order', () => {
  assert.deepEqual(ask({ x: 90, y: 0 }), { Name: 'Cow', Index: 1, Place: places[1], Distance: 10, Found: 1, says: undefined });
  const l = ask([{ x: 0, y: 99 }, { x: 1, y: 0 }]); assert.deepEqual([l.Name, l.Index, l.Found], [['Pig', 'Hen'], [2, 0], [1, 1]]);
  assert.deepEqual(ask([]).Name, [], 'no finger on the glass');
  assert.equal(ask({ x: 50, y: 0 }).Name, 'Hen', 'as far from two: the first one');
});
test('out of reach, switched off or without places nothing is found, and what is drawn there stays with the finger', () => {
  assert.deepEqual(ask({ x: 60, y: 60 }, { Reach: 20 }), { Name: '', Index: -1, Place: { x: 60, y: 60 }, Distance: 0, Found: 0, says: undefined });
  assert.equal(ask({ x: 80, y: 0 }, { Reach: 20 }).Name, 'Cow', 'the border counts');
  assert.deepEqual([ask({ x: 0, y: 0 }, { Enabled: false }).Name, ask({ x: 0, y: 0 }, { Enabled: false }).Found], ['', 0]);
  assert.equal(ask({ x: 0, y: 0 }, { Places: [] , Names: '' }).Index, -1);
});
test('names that do not fit the places are said; without names the number is enough', () => {
  assert.match(ask({ x: 0, y: 99 }, { Names: 'Hen\nCow' }).says, /Places has 3 places, Names has 2 names/); assert.equal(ask({ x: 0, y: 99 }, { Names: 'Hen\nCow' }).Name, '');
  const r = ask({ x: 0, y: 99 }, { Names: '' }); assert.deepEqual([r.Index, r.Name, r.says], [2, '', undefined]);
});
