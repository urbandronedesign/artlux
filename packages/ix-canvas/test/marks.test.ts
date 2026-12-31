import { test } from 'node:test';
import assert from 'node:assert/strict';
import { goBack, newWalking, shapeOf, walked, walkOn } from '../src/marks.ts';
import type { Walking } from '../src/marks.ts';

type Pt = [number, number];
const middle = (f: readonly Pt[]): Pt => [f.reduce((s, p) => s + p[0], 0) / 4, f.reduce((s, p) => s + p[1], 0) / 4];
/** Somebody stands there for so long, seen 20 times a second. */
function stand(w: Walking, from: number, ms: number, ...people: Pt[]): Walking {
  for (let t = from; t <= from + ms; t += 50) w = walkOn(w, t, people.map(([x, y]) => ({ x, y })), middle);
  return w;
}
const corners: Pt[] = [[-2, 1], [2, 1], [2, -1], [-2, -1]];
const four = () => corners.reduce((w, p, i) => stand(w, i * 3000, 2100, p), newWalking());

test('a mark is taken from one person who stands still for two seconds', () => {
  assert.equal(stand(newWalking(), 0, 1900, [1, 1]).taken.length, 0);
  const w = stand(newWalking(), 0, 2000, [1, 1]); assert.deepEqual(w.taken, [[1, 1]]); assert.equal(w.say, 'Go to mark 2');
  // Who has not gone on is not the next mark.
  const same = stand(w, 2100, 4000, [1.2, 1]); assert.equal(same.taken.length, 1); assert.equal(same.say, 'Go to mark 2');
});
test('moving starts again; a short loss does not', () => {
  let w = stand(newWalking(), 0, 1500, [0, 0]); w = stand(w, 1550, 1500, [0.4, 0]); assert.equal(w.taken.length, 0);
  w = stand(w, 3100, 700, [0.4, 0]); assert.equal(w.taken.length, 1);
  w = stand(newWalking(), 0, 1500, [0, 0]); w = walkOn(w, 1700, [], middle); w = stand(w, 1900, 200, [0.05, 0]); assert.equal(w.taken.length, 1);
  w = stand(newWalking(), 0, 1500, [0, 0]); w = stand(w, 1550, 800, ); w = stand(w, 2400, 500, [0, 0]); assert.equal(w.taken.length, 0);
});
test('two people are said and nobody is waited for', () => {
  const two = stand(newWalking(), 0, 5000, [0, 0], [2, 0]); assert.equal(two.taken.length, 0); assert.equal(two.say, 'Only one person on the floor, please.');
  const none = stand(newWalking(), 0, 60000); assert.equal(none.taken.length, 0); assert.equal(none.say, 'Stand on mark 1'); assert.equal(walked(none), false);
});
test('after four the middle says how far it is off', () => {
  const w = four(); assert.equal(w.taken.length, 4); assert.equal(w.say, 'Stand here'); assert.equal(walked(w), false);
  const done = stand(w, 20000, 2100, [0.07, 0]); assert.equal(done.off, 7); assert.equal(walked(done), true); assert.match(done.say, /^7 cm off/);
  assert.equal(goBack(done).taken.length, 3); assert.equal(goBack(w).say, 'Go to mark 4');
});
test('crooked marks are refused with their sentence', () => {
  const crossed: Pt[] = [[-2, 1], [2, -1], [2, 1], [-2, -1]];
  const w = crossed.reduce((w, p, i) => stand(w, i * 3000, 2100, p), newWalking());
  assert.match(w.bad!, /cross each other/); assert.equal(walked(w), true); assert.equal(w.say, w.bad);
});
test('the shape of the screens changes with corners, slices and the calibration file, and not with a name', () => {
  const s = { name: 'a', width: 1920, height: 1080, mapping: { cornerPin: [0] } };
  assert.equal(shapeOf([s]), shapeOf([{ ...s, name: 'b' }]));
  for (const other of [{ ...s, mapping: { cornerPin: [1] } }, { ...s, pieces: [{ name: 'p' }] }, { ...s, calibrated: true }]) assert.notEqual(shapeOf([s]), shapeOf([other]));
});
