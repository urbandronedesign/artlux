// A quarter of the 1,000 random visits: in files of their own, so they run at the same time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check, rates } from './visits.ts';

test('250 random visits: never a fault, twice the same, the same after a restore', t => {
  const seen = check(751, 1001, 400);
  t.diagnostic(JSON.stringify(seen));
  for (const k of ['enter', 'leave', 'set', 'refused', 'late', 'unheard', 'clamped', 'edited', 'restored']) assert.ok(seen[k]! > 20, `${k} was hardly tried: ${seen[k]}`);
});
test('50 more at 30 and at 60 images per second: the same states at the same moments', t => { const n = rates(5151, 5201, 600); t.diagnostic(`${n} entered or left`); assert.ok(n > 1000); });
