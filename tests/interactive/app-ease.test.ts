// The Timeline of ArtLux Interactive has the curves of ArtLux Show: a copy, held here to the original.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EASES } from '@artlux/ix-contracts';
import { ease, valueAt } from '@artlux/ix-graph';

// Not a plain import: the types of ArtLux Show are checked by its own settings, not by ours.
const show = '../../src/renderer/services/automation.ts', { EASE_FN, sampleLane } = await import(show) as { EASE_FN: Record<string, (x: number) => number>; sampleLane: (k: object[], t: number, c: object, log: boolean) => number };

test('every name, the same number', () => {
  const names = EASES.filter(n => n.startsWith('ease'));
  assert.deepEqual([...names].sort(), Object.keys(EASE_FN).sort());
  for (const n of names) for (let i = 0; i <= 200; i++) assert.equal(ease(n, i / 200), EASE_FN[n]!(i / 200), `${n} at ${i / 200}`);
});
test('a whole track, also before its first key and after its last', () => {
  const values = [3, -2, 7, 7, 0.5, 12], keys = EASES.map((e, i) => ({ id: `k${i}`, t: 100 + i * 137, v: values[i % values.length]!, ease: e })), lane = keys.map(k => ({ t: k.t, v: k.v, curve: k.ease }));
  for (let t = 0; t < 5000; t += 7.3) assert.equal(valueAt(keys, t, 0), sampleLane(lane, t, { i: 0 }, false), `at ${t}`);
});
