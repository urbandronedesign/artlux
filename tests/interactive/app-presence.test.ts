// Is somebody at the table? (src/interactive/renderer/presence.ts)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { NumberedPeople, PuckPose } from '@artlux/ix-contracts';
import { checkShow, createPlayer, newShow } from '@artlux/ix-show';
import type { ShowDo } from '@artlux/ix-show';
import { createPresence, fingersOn, HERE_MS, LIES_MS, OVER_MS, STILL_MS } from '../../src/interactive/renderer/presence.ts';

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

/** People on the floor, in metres: [id, x, y]. */
const floor = (...l: [number, number, number][]): NumberedPeople => ({ Floor: { width: 6.4, height: 3.6, heard: true, people: l.map(([id, x, y]) => ({ id, x, y, speed: 0, direction: 0, since: 0 })) } });
test('somebody on the floor is use, and the visit is over a while after the last one', () => {
  const p = createPresence(), see = (t: number, people?: NumberedPeople) => is(p.see(t, false, [], 1, people));
  assert.deepEqual(see(0, floor()), [false, false]); assert.deepEqual(see(100, floor([1, 0, 0])), [true, true]); assert.deepEqual(see(99 + HERE_MS, floor()), [true, true]);
  assert.deepEqual(see(100 + HERE_MS, floor()), [false, true]); assert.deepEqual(see(100 + OVER_MS, floor()), [false, false]);
});
test('a chair that the sensor takes for somebody counts for ten minutes only; who moves 0.3 m counts again', () => {
  const p = createPresence(), see = (t: number, id: number, x: number, visit = 1) => p.see(t, false, [], visit, floor([id, x, 0])).use;
  const trembles = (from: number, to: number) => { let use = false; for (let t = from; t <= to; t += 1000) use = see(t, 1, (t / 1000) % 2 ? 0.02 : -0.02); return use; };
  assert.equal(trembles(0, STILL_MS - 1000), true); assert.equal(trembles(STILL_MS, STILL_MS + HERE_MS - 2000), true, 'a while more, as after anybody');
  assert.equal(trembles(STILL_MS + HERE_MS - 1000, STILL_MS + 30_000), false); const t = STILL_MS + 30_000;
  assert.equal(see(t + 100, 7, 0), false, 'lost for a moment and numbered again: the same chair'); assert.equal(see(t + 200, 1, 0.01, 2), false, 'nor does a new visit make it somebody');
  assert.equal(see(t + 300, 1, 0.25), false); assert.equal(see(t + 400, 1, 0.35), true, 'moved 0.3 m');
});
test('slowly walking is walking, and a second one beside a chair counts', () => {
  const p = createPresence(); for (let t = 0; t <= 2 * STILL_MS; t += 1000) p.see(t, false, [], 1, floor([1, t / 100_000, 0])); assert.equal(p.see(2 * STILL_MS + 1000, false, [], 1, floor([1, 12.01, 0])).use, true);
  const q = createPresence(); for (let t = 0; t <= STILL_MS + 60_000; t += 1000) q.see(t, false, [], 1, floor([1, 0, 0])); assert.equal(q.see(STILL_MS + 61_000, false, [], 1, floor([1, 0, 0], [2, 1, 0])).use, true);
});
test('people and fingers at once: one visit, and it ends after the last of both', () => {
  const p = createPresence(); p.see(0, true, [], 1, floor()); p.see(5000, false, [], 1, floor([1, 0, 0]));
  assert.deepEqual(is(p.see(4999 + HERE_MS, false, [], 1, floor())), [true, true]); assert.deepEqual(is(p.see(4999 + OVER_MS, false, [], 1, floor())), [false, true]); assert.deepEqual(is(p.see(5000 + OVER_MS, false, [], 1, floor())), [false, false]);
});
test('a finger on a screen is a finger, also one that only tapped', () => {
  const f = { id: 1, x: 0, y: 0, output: 'wall' };
  assert.equal(fingersOn([], undefined), false); assert.equal(fingersOn([{ role: 'foot' }], { points: [], ups: [] }), false); assert.equal(fingersOn([{ role: 'finger' }]), true); assert.equal(fingersOn([], { points: [f], ups: [] }), true); assert.equal(fingersOn([], { points: [], ups: [1] }), true);
});
test('a show of two projects that waits for visits goes on with people', () => {
  const made = checkShow({ ...newShow('x'), rows: ['a', 'b'].map(id => ({ id, project: `projects/${id}`, stays: { for: 'visits', n: 2 } })) }); assert.ok(made.ok);
  const show = createPlayer({ file: made.file, at: 0, was: null }), presence = createPresence(), seen: string[] = []; let on = false, at = 0;
  const act = (todo: ShowDo[]): void => { for (const d of todo) if (d.do === 'check') act(show.tell({ is: 'checked', row: d.row, reason: null }, at)); else if (d.do === 'change') { seen.push(d.row); act(show.tell({ is: 'changed', id: d.id }, at)); } };
  act(show.ask({ do: 'start' }, at).todo);
  // As stage.ts does it: somebody stands there for 3 s, then nobody for 30 s.
  const visitor = (x: number) => { for (let i = 0; i < 33; i++) { at += 1000; const p = presence.see(at, false, [], 1, i < 3 ? floor([1, x, 0]) : floor()); if (p.visit !== on) act(show.tell({ is: 'visit', on: on = p.visit }, at)); act(show.tell({ is: 'tick' }, at)); } };
  visitor(0); assert.equal(show.now().visitsLeft, 1); visitor(1); assert.deepEqual(seen, ['a', 'b']);
});
/** A key of the keyboard, as it changed in this image. */
const key = (down: boolean, there = true) => ({ Keyboard: { there, changes: [{ code: 'Space', down, value: down ? 1 : 0 }] } });
test('a press of a key is use; a key that stays down is not, nor what goes up because the keyboard is lost', () => {
  const p = createPresence(), see = (t: number, keys?: ReturnType<typeof key> | { Keyboard: { there: boolean } }) => is(p.see(t, false, [], 1, undefined, keys));
  assert.deepEqual(see(0, { Keyboard: { there: true } }), [false, false]); assert.deepEqual(see(100, key(true)), [true, true]);
  assert.deepEqual(see(100 + HERE_MS, { Keyboard: { there: true } }), [false, true], 'held, or stuck'); assert.deepEqual(see(100 + OVER_MS, { Keyboard: { there: true } }), [false, false]);
  assert.deepEqual(see(200 + OVER_MS, key(false, false)), [false, false]);
});
test('a tap on a phone is use; a phone that is only there, or holds, is not', () => {
  const p = createPresence(), see = (t: number, more: object = {}, presses?: { id: number; which: number; key: string; round: number }[]) => is(p.see(t, false, [], 1, undefined, undefined, { running: true, address: '', here: [{ id: 1, ...more }], ...(presses && { presses }) }));
  assert.deepEqual(see(0), [false, false]); assert.deepEqual(see(100, { held: 0 }), [false, false]); assert.deepEqual(see(200, {}, [{ id: 1, which: 0, key: '0/a', round: 0 }]), [true, true]);
  assert.deepEqual(see(200 + HERE_MS, { held: 0 }), [false, true]); assert.deepEqual(see(200 + OVER_MS), [false, false]);
});
