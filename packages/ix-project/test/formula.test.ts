import { test } from 'node:test';
import assert from 'node:assert/strict';
import { broken, problems } from './help.ts';

const said = (Formula?: string) => problems(broken((p: any) => { p.root.nodes.sum = { use: 'artlux/formula@1', at: [0, 0], ...(Formula !== undefined && { set: { Formula } }) }; })).filter(x => x.node === 'sum' && /Result is 0/.test(x.text)).map(x => [x.level, x.text]);
test('a Formula that cannot be read is an error with one sentence, before anything plays', () => {
  assert.deepEqual(said(), []); assert.deepEqual(said('A / B'), []);
  assert.deepEqual(said('2A'), [['error', '"Formula": Something is missing between 2 and A. For times write 2 * A. Until then its Result is 0']]);
  assert.deepEqual(said(' '), [['error', '"Formula": Write a formula, such as A * 2 + B. Until then its Result is 0']]);
});
