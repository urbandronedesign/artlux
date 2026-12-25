import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Picture } from '@artlux/ix-contracts';
import { look, mixViews, toScene, whole } from '../src/camera.ts';
import { shares, weigh } from '../src/mix.ts';

const s = (run: number, node = 'n'): Picture => ({ kind: 'scene', run, node }), mix = (a: Picture | null, b: Picture | null, amount: number): Picture => ({ kind: 'mix', a, b, amount });
const near = (a: number, b: number, by = 1e-9) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
const of = (p: Picture | null) => Object.fromEntries(weigh(p).seen.map(x => [`${x.run}/${x.node}`, x.weight]));

test('a weight is the product of the amounts; twice in a mix, added; 0 is listed', () => {
  assert.deepEqual(of(s(1)), { '1/n': 1 });
  assert.deepEqual(of(mix(mix(s(1), s(2), 0.25), s(3), 0.5)), { '1/n': 0.375, '2/n': 0.125, '3/n': 0.5 });
  assert.deepEqual(of(mix(s(1), mix(s(1), s(2), 0.5), 0.5)), { '1/n': 0.75, '2/n': 0.25 });
  assert.deepEqual(of(mix(s(1), s(2), 0)), { '1/n': 1, '2/n': 0 });
  assert.deepEqual(of(mix(null, s(2), 0.3)), { '2/n': 0.3 });
  assert.deepEqual(of(null), {});
});
test('sorted by run as a number, then node; an amount out of range is brought back', () => {
  assert.deepEqual(weigh(mix(mix(s(10), s(2, 'b'), 0.5), s(2, 'a'), 0.5)).seen.map(x => `${x.run}/${x.node}`), ['2/a', '2/b', '10/n']);
  assert.deepEqual(of(mix(s(1), s(2), 7)), { '1/n': 0, '2/n': 1 });
  assert.match(weigh(mix(s(1), s(2), NaN)).wrong[0]!, /not a number/);
});
test('what is not a layer is said, and a doubling mix ends', () => {
  assert.match(weigh({ kind: 'film', player: 'x', file: 'a.mp4', time: 0, playing: true }).wrong[0]!, /A film cannot/);
  let p: Picture = s(1); for (let i = 0; i < 60; i++) p = mix(p, p, 0.5);
  assert.match(weigh(p).wrong.join(), /too large/);
});
test('fading layers share the pixels without a gap', () => {
  assert.deepEqual(shares([0.25, 0.75]), [{ from: 0, to: 0.25 }, { from: 0.25, to: 1 }]);
  for (const list of [[0.8, 0.8], [1, 1], [0.3, 0.9]]) shares(list).forEach((x, i) => { near(x.to - x.from, list[i]!); assert.ok(x.from >= 0 && x.to <= 1); });
});

const T = { width: 1600, height: 900 }, corner = { x: 1500, y: 800, width: 160 };
test('the camera: the whole table, pulled by weight, back by itself', () => {
  assert.deepEqual(look([], [], T), whole(T));
  assert.deepEqual(look([{ view: null, weight: 1 }], [{ view: corner, weight: 0 }], T), whole(T));
  const all = look([{ view: null, weight: 1 }], [{ view: corner, weight: 1 }], T); near(all.x, 1500); near(all.width, 160, 1e-9);
  near(look([], [{ view: corner, weight: 0.5 }], T).width, Math.sqrt(1600 * 160), 1e-6);
  const own = look([{ view: corner, weight: 1 }], [{ view: null, weight: 1 }], T); near(own.x, 1500);
});
test('during a zoom, what is seen lies between the two frames, and moves without a jump', () => {
  let before = look([], [{ view: corner, weight: 0 }], T);
  for (let w = 0.001; w <= 1; w += 0.001) {
    const v = look([], [{ view: corner, weight: w }], T);
    assert.ok(v.x + v.width / 2 >= corner.x + 80 - 1e-6 && v.x + v.width / 2 <= 1600 + 1e-6, `the corner is seen at ${w}`);
    // The exact path between two views.
    near(v.x, 800 + 700 * (1600 - v.width) / (1600 - 160), 1e-6);
    assert.ok(Math.abs(v.x - before.x) < 5); before = v;
  }
});
test('three views: any order gives the same, more than 1 in all is brought back', () => {
  const l = [{ view: { x: 1, y: 2, width: 100 }, weight: 0.5 }, { view: { x: 50, y: 9, width: 300 }, weight: 0.3 }, { view: { x: 7, y: 80, width: 900 }, weight: 0.2 }];
  const a = mixViews(l), b = mixViews([...l].reverse()); near(a.x, b.x); near(a.y, b.y); near(a.width, b.width);
  const c = look([], [{ view: { x: 100, y: 0, width: 200 }, weight: 1 }, { view: { x: 300, y: 0, width: 200 }, weight: 1 }], T); near(c.x, 200); near(c.width, 200, 1e-9);
});
test('a finger on a zoomed picture', () => {
  assert.deepEqual(toScene({ x: 10, y: 20 }, whole(T), T), { x: 10, y: 20 });
  assert.deepEqual(toScene({ x: 0, y: 450 }, corner, T), { x: 1420, y: 800 });
});
