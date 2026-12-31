// Pictures with a Transform: which numbers each layer gets.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Picture, Transform } from '@artlux/ix-contracts';
import { flatten } from '../src/picture.ts';
/** Processor time of this process, in ms: what others do on the PC does not count, slow code does. */
const cpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };

const film = (player: string): Picture => ({ kind: 'film', player, file: `${player}.mp4`, time: 0, playing: true });
const mix = (a: Picture | null, b: Picture | null, amount: number): Picture => ({ kind: 'mix', a, b, amount });
/** As Transform (SRT) 2D writes it: clockwise, x and z on the table. */
const T = (x: number, y: number, size = 1, turn = 0): Transform => { const c = Math.round(Math.cos(turn * Math.PI / 180) * 1e12) / 1e12 * size, s = Math.round(Math.sin(turn * Math.PI / 180) * 1e12) / 1e12 * size; return { kind: 'transform', m: [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, x, 0, y, 1].map(v => v + 0) }; };
const placed = (picture: Picture, transform: Transform): Picture => ({ kind: 'placed', picture, transform });
const flat = (m: number[] | undefined) => m && [0, 2, 8, 10, 12, 14].map(i => Math.round(m[i]! * 1e6) / 1e6 + 0);
const seen = (p: unknown) => flatten(p).layers.map(l => [l.key, Math.round(l.opacity * 1e6) / 1e6, flat(l.transform?.m)]);

test('one picture: the numbers as they came; without a Transform there are none', () => {
  assert.deepEqual(seen(placed(film('a'), T(10, 20, 2, 90))), [['film:a', 1, [0, 2, -2, 0, 10, 20]]]); assert.deepEqual(flatten(film('a')).layers[0], { key: 'film:a', picture: film('a'), opacity: 1 });
});

test('a Transform round a Transform: the inner one first', () => {
  // Moved by 100, then turned by a quarter: what was to the right is below. The other way round it stays to the right.
  assert.deepEqual(seen(placed(placed(film('a'), T(100, 0)), T(0, 0, 1, 90)))[0]![2], [0, 1, -1, 0, 0, 100]); assert.deepEqual(seen(placed(placed(film('a'), T(0, 0, 1, 90)), T(100, 0)))[0]![2], [0, 1, -1, 0, 100, 0]);
  assert.deepEqual(seen(placed(placed(film('a'), T(100, 0)), T(5, 0, 2)))[0]![2], [2, 0, 0, 2, 205, 0]);
});

test('round a mix it places each picture of it, and leaves keys and opacities as they were', () => {
  const red: Picture = { kind: 'fill', colour: { r: 1, g: 0, b: 0 } }, inner = mix(film('a'), mix(red, placed(film('b'), T(0, 7)), 0.5), 0.5), at = [0.5, 0, 0, 0.5, 100, 0];
  assert.deepEqual(seen(placed(inner, T(100, 0, 0.5))).map(l => l[2]), [at, at, [0.5, 0, 0, 0.5, 100, 3.5]]); assert.deepEqual(seen(placed(inner, T(100, 0, 0.5))).map(l => l.slice(0, 2)), seen(inner).map(l => l.slice(0, 2)));
  assert.deepEqual(seen(mix(film('a'), placed(film('b'), T(1, 2)), 0.25)), [['film:a', 1, undefined], ['film:b', 0.25, [1, 0, 0, 1, 1, 2]]]);
  assert.equal(seen(placed(red, T(1, 1)))[0]![0], 'fill:one');
});

test('one film at two places in a fade is one layer that travels: no jump, the short way round, the ends exact', () => {
  const a = T(0, 0), b = T(400, -200, 0.5, 170); let was = flatten(mix(placed(film('f'), a), placed(film('f'), b), 0)).layers[0]!.transform!.m;
  assert.deepEqual(was, a.m); assert.deepEqual(flatten(mix(placed(film('f'), a), placed(film('f'), b), 1)).layers[0]!.transform!.m, b.m);
  for (let i = 1; i <= 100; i++) {
    const l = flatten(mix(placed(film('f'), a), placed(film('f'), b), i / 100)).layers, m = l[0]!.transform!.m; assert.equal(l.length, 1); assert.equal(l[0]!.opacity, 1);
    m.forEach((v, n) => assert.ok(Math.abs(v - was[n]!) <= (n > 11 ? 4.01 : 0.04), `${i}: ${n}`)); assert.ok(Math.hypot(m[0]!, m[2]!) >= 0.4999, 'never pressed to nothing'); was = m;
  }
  // From filling the screen to small, and 350 is 10 the other way.
  assert.deepEqual(seen(mix(film('f'), placed(film('f'), T(100, 0, 0.5)), 0.5))[0]![2], [0.75, 0, 0, 0.75, 50, 0]);
  const m = flatten(mix(film('f'), placed(film('f'), T(0, 0, 1, 350)), 0.5)).layers[0]!.transform!.m; assert.ok(Math.abs(Math.atan2(m[2]!, m[0]!) * 180 / Math.PI + 5) < 1e-6);
  const over = flatten(mix(placed(film('f'), T(0, 0, 1, 170)), placed(film('f'), T(0, 0, 1, 190)), 0.5)).layers[0]!.transform!.m; assert.ok(Math.abs(over[0]! + 1) < 1e-9 && Math.abs(over[2]!) < 1e-9, 'through 180, not back through 0');
  // Unseen at two places: where it stood first, and numbers.
  assert.deepEqual(seen(mix(film('g'), mix(placed(film('f'), T(5, 0)), placed(film('f'), T(9, 0)), 0.5), 0))[1], ['film:f', 0, [1, 0, 0, 1, 5, 0]]);
  // The silent side does not move it.
  assert.deepEqual(seen(mix(film('f'), placed(film('f'), T(100, 0)), 0)), [['film:f', 1, undefined]]);
});

test('a Transform that is none is said and left out; nothing inside is nothing; depth and doubling cannot hang', () => {
  for (const transform of [null, undefined, 5, { m: [1, 2] }, { m: new Array(16).fill(NaN) }, { m: new Array(16).fill('1') }]) { const f = flatten({ kind: 'placed', picture: film('a'), transform }); assert.ok(f.lost); assert.equal(f.layers[0]!.transform, undefined); assert.equal(f.layers[0]!.opacity, 1); }
  assert.ok(!flatten(placed(film('a'), T(0, 0))).lost); for (const picture of [null, 5, {}]) for (const over of [false, true]) assert.equal(flatten({ kind: 'placed', picture, transform: T(0, 0) }, over).layers.length, over ? 0 : 1);
  let deep: Picture = film('a'); for (let i = 0; i < 40; i++) deep = placed(deep, T(1, 0)); assert.ok(flatten(deep).full);
  let twice: Picture = film('a'); for (let i = 0; i < 31; i++) twice = i % 2 ? placed(twice, T(1, 0)) : mix(twice, twice, 0.5); const t = cpu(); assert.ok(flatten(twice).full); assert.ok(cpu() - t < 500);
  const loop: any = { kind: 'placed', transform: T(1, 1) }; loop.picture = loop; assert.ok(flatten(loop).full);
});
