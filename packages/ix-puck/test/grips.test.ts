import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGrips } from '../src/grips.ts';
import type { Untimed } from '../src/grips.ts';

/** A piece that takes what hands write one image later, as the real one does. */
function piece(start = 10) {
  let value = start, waiting: number[] = [], shown = start;
  const sent: number[] = [], g = createGrips((h: Untimed) => { if (h.kind === 'turn') { sent.push(h.value as number); waiting.push(h.value as number); } }, () => shown);
  return { g, sent, image(other?: number) { shown = value; if (waiting.length) value = Math.min(24, Math.max(0, waiting.at(-1)!)); if (other !== undefined) value = other; waiting = []; g.image(); }, get value() { return value; } };
}
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test('it turns by difference: taking it changes nothing', () => {
  const p = piece(), h = p.g.take('hour', 1, false, 0, 24);
  for (let i = 0; i < 5; i++) p.image(); near(p.value, 10);
  h.turn(0.25); for (let i = 0; i < 3; i++) p.image(); near(p.value, 16); h.turn(-0.125); h.drop(); p.image(); near(p.value, 13);
  const n = p.sent.length; p.image(); assert.equal(p.sent.length, n, 'let go, it writes no more');
});
test('past the end nothing is saved up: it comes back at once', () => { const p = piece(20), h = p.g.take('hour', 1, false, 0, 24); h.turn(0.9); p.image(); near(p.sent.at(-1)!, 24); h.turn(-0.25); p.image(); near(p.sent.at(-1)!, 18); });
test('somebody else moves it: the hand goes on from there', () => {
  const p = piece(), h = p.g.take('hour', 1, false, 0, 24); h.turn(0.1); for (let i = 0; i < 4; i++) p.image();
  p.image(3); p.image(); near(p.sent.at(-1)!, 3); h.turn(0.25); for (let i = 0; i < 3; i++) p.image(); near(p.value, 9);
});
test('two hands on one channel move it together; a channel of each puck is two values', () => {
  const p = piece(), a = p.g.take('hour', 1, false, 0, 24), b = p.g.take('hour', 2, false, 0, 24); a.turn(0.125); b.turn(0.125); p.image(); near(p.sent.at(-1)!, 16); a.drop(); b.turn(0.125); p.image(); near(p.sent.at(-1)!, 19); b.drop(); b.drop();
  const q = piece(), c = q.g.take('x', 1, true, 0, 24), d = q.g.take('x', 2, true, 0, 24); c.turn(0.25); q.image(); assert.deepEqual(q.sent.slice(-2), [16, 10]); c.drop(); d.drop();
});
test('a dial whose page has gone writes nothing more, not even a last time', () => {
  const sent: unknown[] = [], g = createGrips(h => sent.push(h), () => 10), grip = g.take('hour', 1, false, 0, 24); grip.turn(0.1); g.image(); const n = sent.length; assert.ok(n > 0);
  grip.leave(); g.image(); grip.drop(); assert.equal(sent.length, n);
});
