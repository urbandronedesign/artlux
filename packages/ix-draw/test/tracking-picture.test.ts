// The tails and colours of *TrackingPicture*, counted. What it looks like on the card: tests/interactive/tracking-picture.cjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MOST_TAIL, personColour, type TrackedDot } from '@artlux/ix-contracts';
import { ribbon, RIBBON, tail, walk, type Walker } from '../src/two-d/tracking-picture.ts';

const close = (a: number, b: number, by: number, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`);
const length = (l: { x: number; y: number }[]) => l.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - l[i]!.x, p.y - l[i]!.y), 0);
/** One who walks at 1 m/s on a floor 3.125 m high: 320 units a second. */
const UNITS = 320;
function walked(hz: number, seconds: number, for_ = 4) {
  const all = new Map<number, Walker>(); let now = 0;
  for (let k = 0; k <= for_ * hz; k++) { now = k * 1000 / hz; walk(all, [[1, UNITS * now / 1000, 0, 90, 1]], now, seconds); }
  return { all, now, w: all.get(1)! };
}

test('the colours of the numbers 1 to 8 are those of Show: hsl((id x 47) mod 360, 95%, 58%)', () => {
  const show = readFileSync(new URL('../../../plugins/lidar-tracking/src/trackingRenderer.ts', import.meta.url), 'utf8');
  assert.match(show, /\(\(id \* 47\) % 360\) \/ 360, s = 0\.95, l = 0\.58/, 'Show has another rule now');
  for (let id = 1; id <= 8; id++) {
    // HSL to RGB as CSS says it, not as our own code does.
    const h = (id * 47) % 360, c = (1 - Math.abs(2 * 0.58 - 1)) * 0.95, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = 0.58 - c / 2, [r, g, b] = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(h / 60)]!;
    const got = personColour(id); close(got.r, r! + m, 1e-9, `${id} red`); close(got.g, g! + m, 1e-9, `${id} green`); close(got.b, b! + m, 1e-9, `${id} blue`);
  }
});

test('a tail of 1.2 s at 1 m/s is 1.2 m long, the same at 30 and 60 images a second, and a long one has no more than 90 places', () => {
  for (const hz of [30, 60]) { const { w, now } = walked(hz, 1.2), l = tail(w, now, 1.2); close(length(l), 1.2 * UNITS, 0.5, `${hz}`); close(l.at(-1)!.x, UNITS * 4, 1e-9); close(l[0]!.x, UNITS * (4 - 1.2), 0.5); }
  const long = walked(60, 30, 40); assert.ok(long.w.trail.length <= MOST_TAIL, `${long.w.trail.length}`); close(length(tail(long.w, long.now, 30)), 30 * UNITS, 0.04 * 30 * UNITS);
  assert.deepEqual(tail(walked(60, 0).w, 4000, 0), []);
});

test('who stands keeps no tail after its time, and then nothing is looked at again; who starts to walk again has a tail from where they stood', () => {
  const all = new Map<number, Walker>(), stand: TrackedDot = [1, 100, 0, 0, 0];
  let now = 0; walk(all, [[1, 0, 0, 90, 1]], now, 1.2);
  assert.equal(walk(all, [stand], now += 16, 1.2), true);
  while (walk(all, [stand], now += 16, 1.2)) assert.ok(now < 3000, 'it never rests');
  assert.ok(now > 1200 && now < 1500, `${now}`); assert.equal(length(tail(all.get(1)!, now, 1.2)), 0);
  // Ten seconds later, and nobody looked in between.
  walk(all, [[1, 120, 0, 90, 1]], now += 10_000, 1.2);
  close(length(tail(all.get(1)!, now, 1.2)), 20, 1e-6, 'from where they stood, not from where they were long ago');
});

test('who left: the tail runs out and the person is forgotten', () => {
  const { all, now } = walked(60, 1.2);
  assert.equal(walk(all, [], now + 16, 1.2), true);
  const left = all.get(1)!; assert.equal(left.left, now + 16);
  close(length(tail(left, now + 616, 1.2)), 0.6 * UNITS, 8);
  assert.equal(walk(all, [], now + 16 + 1300, 1.2), false); assert.equal(all.size, 0);
  // Without a tail the dot still fades for a moment.
  const none = walked(60, 0); walk(none.all, [], none.now + 16, 0); assert.equal(none.all.size, 1); walk(none.all, [], none.now + 400, 0); assert.equal(none.all.size, 0);
});

test('the tail is half as wide at the dot as 0.6 of the radius, and nothing at its end; it gets pale', () => {
  const { w, now } = walked(60, 1.2), spots = tail(w, now, 1.2), d = new Float32Array(spots.length * 6 * RIBBON), end = ribbon(d, 0, spots, now, 1.2, 40, { r: 1, g: 0.5, b: 0 }, 1);
  assert.equal(end, (spots.length - 1) * 6 * RIBBON);
  const corners = Array.from({ length: end / RIBBON }, (_, i) => d.subarray(i * RIBBON, (i + 1) * RIBBON)), head = corners.filter(c => Math.abs(c[0]! - UNITS * 4) < 1e-3), foot = corners.filter(c => Math.abs(c[0]! - UNITS * 2.8) < 1);
  close(head[0]![3]!, 24, 1e-4, 'half width at the dot'); close(Math.abs(head[0]![1]!), 25, 1e-4, 'with one pixel for the soft edge'); close(head[0]![7]!, 1, 1e-6);
  close(foot[0]![3]!, 0, 0.05); close(foot[0]![7]!, 0, 1e-4);
  // Somebody who came half a second ago: the tail is younger than its time, and ends in a point all the same.
  const young = walked(60, 1.2, 0.5), short = tail(young.w, young.now, 1.2), e = new Float32Array(short.length * 6 * RIBBON);
  ribbon(e, 0, short, young.now, 1.2, 40, { r: 1, g: 1, b: 1 }, 1);
  close(e[0]!, 0, 1e-4, 'the first corner is at the start'); close(e[3]!, 0, 1e-4, 'half width there');
  // Standing still in the middle of a tail gives no triangle without a length.
  assert.equal(ribbon(d, 0, [{ t: now - 100, x: 1, y: 1 }, { t: now, x: 1, y: 1 }], now, 1.2, 40, { r: 1, g: 1, b: 1 }, 1), 0);
});
