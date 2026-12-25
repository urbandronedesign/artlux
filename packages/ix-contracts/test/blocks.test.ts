import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLOCK_SHELVES, DRAW, FIT, partPins, SHELVES, type Pin } from '../src/index.ts';

test('a pin of an old project gives what it always gave', () => {
  assert.deepEqual(partPins('block:a', 'in', [{ name: 'Film', kind: 'content' }, { name: 'Height', kind: 'number' }]), [{ name: 'Film', kind: 'content' }, { name: 'Height', kind: 'number', also: ['list'] }]);
});
test('what a pin says about itself comes to the node and to Details', () => {
  const time: Pin = { name: 'Time', kind: 'number', value: 20, min: 1, max: 60, unit: 's', about: 'For one question', more: true };
  assert.deepEqual(partPins('block:quiz', 'in', [time]), [{ name: 'Time', kind: 'number', value: 20, min: 1, max: 60, unit: 's', about: 'For one question', optional: true, also: ['list'] }]);
  assert.deepEqual(partPins('block:quiz', 'in', [{ name: 'Look', kind: 'text', value: 'Buttons', choices: ['Buttons', 'Cards'] }])[0]!.choices, ['Buttons', 'Cards']);
  assert.equal(partPins('puck:menu', 'out', [{ name: 'Turn', kind: 'number' }])[0]!.also, undefined);
});
test('zero, false and an empty text are first values too', () => {
  assert.deepEqual(partPins('block:a', 'in', [{ name: 'N', kind: 'number', value: 0 }, { name: 'S', kind: 'switch', value: false }, { name: 'T', kind: 'text', value: '' }]).map(p => p.value), [0, false, '']);
});
test('the names that fit are the names of the nodes behind them', () => {
  assert.equal(FIT.gives.finished, 'event'); assert.equal(FIT.turns, 'Turn');
  assert.equal(new Set(BLOCK_SHELVES).size, BLOCK_SHELVES.length);
  assert.ok(Object.keys(DRAW).length > 60 && SHELVES[0]!.name === 'Blocks');
});
