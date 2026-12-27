// What is written for speed gives the same as what is written plainly, to the last digit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { NodeCtx, Transform, Value } from '@artlux/ix-contracts';
import { registry } from '../src/index.ts';
import { tidy } from '../src/small.ts';
import { n, play, project, random, visit } from './help.ts';

test('tidy: the same number as through its text', () => {
  const rnd = random(7), slow = (v: number) => Number(v.toPrecision(12)) + 0, same = (v: number) => assert.ok(Object.is(tidy(v), slow(v)), `${v}: ${tidy(v)} is not ${slow(v)}`);
  for (let i = 0; i < 40000; i++) { same((rnd() - 0.5) * 10 ** (rnd() * 26 - 13)); same(Math.round(rnd() * 1e6) * 0.1); same((Math.round(rnd() * 1e12) + 0.5) * 10 ** -Math.floor(rnd() * 12)); }
  for (const v of [0, -0, 1, -10, 100, 0.99999999999999, 9.9999999999995, 999999999999.5, 1e-10, 1e11, 1e300]) same(v);
  assert.deepEqual([tidy(NaN), tidy(-Infinity)], [0, 0]);
});

test('Transform 3D and 2D: a list of places is each place by itself, lists of other lengths and a carrier too', () => {
  const rnd = random(3), num = () => (rnd() < 0.2 ? Math.round(rnd() * 8) * 45 : (rnd() - 0.5) * 700), set = {}, ctx = { set } as unknown as NodeCtx;
  for (const use of ['artlux/transform-3d@1', 'artlux/transform-2d@1']) {
    const def = registry[use]!, pins = def.in.filter(p => p.kind === 'number').map(p => p.name), of = (i: Record<string, Value>) => def.update(ctx, i, undefined).out.Transform as Value;
    const plain = (): Record<string, Value> => ({ 'Transform In': null, At: { x: num(), y: num() }, ...Object.fromEntries(pins.map(p => [p, num()])) });
    const carriers = [of(plain()), of(plain()), of(plain())];
    for (let round = 0; round < 60; round++) {
      const i = plain(), lists = pins.filter(() => rnd() < 0.4);
      for (const p of lists) i[p] = Array.from({ length: 1 + Math.floor(rnd() * 9) }, num);
      if (rnd() < 0.5) i['Transform In'] = rnd() < 0.5 ? carriers : carriers[0]!;
      const got = of(i), all = Object.values(i).filter(Array.isArray), want = all.length ? Math.max(...all.map(l => l.length)) : 1;
      if (!all.length) { assert.equal((got as unknown as Transform).kind, 'transform'); continue; }
      assert.equal((got as Value[]).length, want);
      (got as Value[]).forEach((g, k) => assert.deepStrictEqual(g, of(Object.fromEntries(Object.entries(i).map(([name, v]) => [name, Array.isArray(v) ? v[k % v.length]! : v])))));
    }
    assert.deepEqual(of({ ...plain(), [pins[0]!]: [] }), [], 'an empty list gives none');
  }
});

test('What cannot be used is said in every image, also when nothing has changed', () => {
  const p = project({ words: n('format-text', { in: { Text: { value: 'x' } } }), a: n('add'), b: n('multiply', { in: { B: { value: 2 } } }) }, 'words.Result > a.A; a.Result > b.A');
  const r = play(p, visit(), [16, 32, 48, 64]);
  assert.deepEqual(r.frames.map(f => f.problems.map(p => p.text)), Array(4).fill(['a: A cannot use what arrives']));
  assert.equal(r.frames[3]!.values['0/b'], r.frames[2]!.values['0/b'], 'and the rest is not made again');
});
