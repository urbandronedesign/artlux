// The counting of the phones of a visit, as the server and a tried visit use it: numbers, a full house, silence, the page that a phone is on.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPhoneRoom, PHONE_GONE, PHONE_SILENT } from '../src/index.ts';

const a = { key: '0/a', round: 0 }, b = { key: '0/b', round: 0 };

test('numbers are given once, ascending; 100 are the most; after a restart it goes on from the next one', () => {
  const r = createPhoneRoom();
  for (let i = 1; i <= 100; i++) assert.equal(r.join(0), i);
  assert.equal(r.join(0), null); assert.equal(r.facts(0).here.length, 100); assert.equal(r.next, 101);
  // They went silent long ago: there is room, and no number comes twice.
  assert.equal(r.join(PHONE_GONE), 101);
  assert.equal(createPhoneRoom(7).join(0), 7);
  assert.equal(r.heard(999, 0), false);
});
test('silent for 5 s lets go, after 60 s it leaves the lists, and it comes back with its number', () => {
  const r = createPhoneRoom(); r.join(0);
  r.says(1, a, { held: 1, pad: { x: 0.2, y: 0.3, down: true }, choice: 0, slider: 0.7 }, 0);
  assert.equal(r.facts(PHONE_SILENT - 1).here[0]!.held, 1);
  assert.deepEqual(r.facts(PHONE_SILENT).here, [{ id: 1, ...a, choice: 0, slider: 0.7, pad: { x: 0.2, y: 0.3, down: false } }]);
  assert.equal(r.facts(PHONE_GONE - 1).here.length, 1); assert.equal(r.facts(PHONE_GONE).here.length, 0);
  assert.equal(r.heard(1, PHONE_GONE + 1), true); assert.equal(r.facts(PHONE_GONE + 1).here[0]!.id, 1);
  // Also when nobody asked for the facts in between.
  r.says(1, a, { held: 0 }, PHONE_GONE + 2); r.heard(1, PHONE_GONE + 2 + PHONE_SILENT);
  assert.equal(r.facts(PHONE_GONE + 2 + PHONE_SILENT).here[0]!.held, undefined);
});
test('what a phone says is of its page; on another page the rest is gone; a tap is told once', () => {
  const r = createPhoneRoom(); r.join(0);
  r.says(1, a, { choice: 1, press: 1 }, 0);
  const first = r.facts(0);
  assert.deepEqual(first.presses, [{ id: 1, which: 1, ...a }]); assert.equal(r.facts(0).presses, undefined);
  r.says(1, b, { slider: 0.5 }, 1);
  assert.deepEqual(r.facts(1).here, [{ id: 1, ...b, slider: 0.5 }]);
  r.says(1, { ...b, round: 1 }, { held: 0 }, 2); r.says(1, { ...b, round: 1 }, { held: undefined }, 3);
  assert.deepEqual(r.facts(3).here, [{ id: 1, ...b, round: 1 }]);
  // The facts are copies: the graph may freeze them.
  Object.freeze(first.here[0]); assert.equal(r.says(1, a, { choice: 0 }, 4), true);
  assert.equal(r.says(2, a, {}, 4), false);
});
