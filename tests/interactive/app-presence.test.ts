// Is somebody at the table? (src/interactive/renderer/presence.ts)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PuckPose } from '@artlux/ix-contracts';
import { createPresence, HERE_MS, LIES_MS, OVER_MS } from '../../src/interactive/renderer/presence.ts';

const puck = (x: number, angle = 0) => ({ puck: 'p1', at: { x, y: 0 }, angle }) as unknown as PuckPose, is = (r: { use: boolean; visit: boolean }) => [r.use, r.visit];
test('a finger: in use for a while, and the visit is over later', () => {
  const p = createPresence();
  assert.deepEqual(is(p.see(0, false, [], 1)), [false, false]); assert.deepEqual(is(p.see(100, true, [], 1)), [true, true]);
  assert.deepEqual(is(p.see(99 + HERE_MS, false, [], 1)), [true, true]); assert.deepEqual(is(p.see(100 + HERE_MS, false, [], 1)), [false, true]); assert.deepEqual(is(p.see(100 + OVER_MS, false, [], 1)), [false, false]);
});
test('a puck that lies still is only forgotten, but one that turns is a hand', () => {
  const p = createPresence();
  p.see(0, false, [], 1); p.see(1000, false, [puck(10)], 1); assert.deepEqual(is(p.see(999 + LIES_MS, false, [puck(12, 2)], 1)), [true, true], 'its feet tremble'); assert.deepEqual(is(p.see(1000 + LIES_MS, false, [puck(12, 2)], 1)), [false, false]);
  assert.deepEqual(is(p.see(2000 + LIES_MS, false, [puck(12, 355)], 1)), [true, true]);
});
test('slowly is a movement too', () => { const p = createPresence(); for (let t = 0; t <= 200_000; t += 1000) p.see(t, false, [puck(t / 1000)], 1); assert.equal(p.see(201_000, false, [puck(201)], 1).use, true); });
test('the project begins a new visit: the old one is over, once', () => { const p = createPresence(); p.see(0, true, [], 1); assert.equal(p.see(100, false, [], 2).ended, true); assert.equal(p.see(200, false, [], 2).ended, undefined); });
