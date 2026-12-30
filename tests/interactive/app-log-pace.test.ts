// A fault that repeats for ever: few lines in the log, and the count of the others.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLogPace } from '../../src/interactive/main/log-pace.ts';

test('the first at once, then one a minute with how often', t => {
  t.mock.timers.enable({ apis: ['Date'] });
  const lines: string[] = [], log = createLogPace(60_000, l => lines.push(l));
  for (let s = 0; s < 180; s++) { log('no page'); t.mock.timers.tick(1000); }
  assert.deepEqual(lines, ['no page', 'no page (59 more like this since the last line)', 'no page (59 more like this since the last line)']);
});

test('another fault is not hidden by one that repeats, and one that comes rarely is written each time', t => {
  t.mock.timers.enable({ apis: ['Date'] });
  const lines: string[] = [], log = createLogPace(60_000, l => lines.push(l));
  log('no page'); log('no page'); log('died: crashed'); assert.deepEqual(lines, ['no page', 'died: crashed']);
  t.mock.timers.tick(3_600_000); log('died: crashed'); assert.equal(lines.at(-1), 'died: crashed');
});
