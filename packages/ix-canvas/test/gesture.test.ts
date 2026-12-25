// Every drag ends, in one of two ways: let go, or as if it had never been.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { again, busy, endStep, gesture, giveUp, stepOf } from '../src/gesture.ts';
import type { At } from '../src/gesture.ts';

const event = (type: string, more: object = {}) => Object.assign(new Event(type, { cancelable: true }), { pointerId: 1, clientX: 0, clientY: 0, buttons: 1, ...more });
function begin() {
  const win = new EventTarget(), said: string[] = [], at: At = { clientX: 0, clientY: 0, pointerId: 1 };
  gesture(at, { move: (_, dx) => said.push(`move ${dx}`), up: (_, moved) => said.push(`up ${moved}`), cancel: () => said.push('cancel') }, win);
  return { said, win, send: (type: string, more?: object) => { const e = event(type, more); win.dispatchEvent(e); return e; } };
}
test('a click, a drag', () => {
  const a = begin(); a.send('pointermove', { clientX: 2 }); a.send('pointerup'); assert.deepEqual(a.said, ['up false']);
  const b = begin(); b.send('pointermove', { clientX: 20 }); assert.ok(busy()); b.send('pointerup', { clientX: 20 }); b.send('pointermove', { clientX: 40 }); assert.deepEqual(b.said, ['move 20', 'up true']); assert.ok(!busy());
});
test('a drag that nobody ends is given up, once', () => {
  for (const [type, more] of [['pointermove', { buttons: 0 }], ['blur', {}], ['pointercancel', {}], ['keydown', { key: 'Escape' }]] as const) {
    const a = begin(); a.send('pointermove', { clientX: 20 }); a.send(type, more); a.send(type, more); a.send('pointerup');
    assert.deepEqual(a.said, ['move 20', 'cancel'], type); assert.ok(!busy());
  }
});
test('shortcuts sleep during a drag, and wake up after it', () => {
  const a = begin(), e = a.send('keydown', { key: 'Delete' }); assert.ok(e.defaultPrevented); assert.ok(!a.send('keydown', { key: 'Shift' }).defaultPrevented);
  a.send('pointerup'); assert.ok(!a.send('keydown', { key: 'Delete' }).defaultPrevented);
});
test('taken with a click somewhere else: it moves without a button, and the next click ends it and nothing else', async () => {
  const take = () => { const win = new EventTarget(), said: string[] = []; gesture({ clientX: 0, clientY: 0, pointerId: 7 }, { move: (_, dx) => said.push(`move ${dx}`), up: () => said.push('up'), cancel: () => said.push('cancel') }, win, true); return { said, send: (type: string, more?: object) => { const e = event(type, more); win.dispatchEvent(e); return e; } }; };
  const a = take(); a.send('pointerup'); a.send('pointermove', { clientX: 30, buttons: 0 }); assert.deepEqual(a.said, ['move 0', 'move 30'], 'the end of the click that took it');
  assert.ok(a.send('pointerdown', { button: 0 }).defaultPrevented); a.send('pointerup'); assert.equal(a.said.at(-1), 'up'); assert.ok(a.send('click').defaultPrevented); await new Promise(r => setTimeout(r, 5)); assert.ok(!a.send('click').defaultPrevented); assert.ok(!busy());
  for (const [t, m] of [['pointerdown', { button: 2 }], ['keydown', { key: 'Escape' }], ['blur', {}]] as const) { const b = take(); b.send(t, m); assert.equal(b.said.at(-1), 'cancel', t); assert.ok(!busy()); }
});
test('one gesture at a time; another finger does not move it', () => {
  const a = begin(); a.send('pointermove', { clientX: 20, pointerId: 2 }); assert.deepEqual(a.said, []);
  const b = begin(); assert.deepEqual(a.said, ['cancel']); b.send('pointermove', { clientX: 9 }); again(); giveUp(); assert.deepEqual(b.said, ['move 9', 'move 9', 'cancel']);
});
test('a step ends with the thing, or after a second without a change', () => {
  const a = stepOf('A', 0); assert.equal(stepOf('A', 900), a); assert.equal(stepOf('A', 1800), a);
  const later = stepOf('A', 2900); assert.notEqual(later, a);
  const b = stepOf('B', 2950); endStep(); assert.notEqual(stepOf('B', 2951), b); assert.notEqual(b, later); assert.notEqual(stepOf('A', 2960), later);
});
