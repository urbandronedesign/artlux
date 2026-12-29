// Land, Erode, Biomes and WorldPoint: what travels on the wire, and that things stand on the ground.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groundAt, LAND, landIn, landPlan, type LandNow, type Transform, type Value } from '@artlux/ix-contracts';
import { n, play, project, visit } from './help.ts';

const given = (use: string, i: Record<string, Value>) => n(use, { in: Object.fromEntries(Object.entries(i).map(([k, value]) => [k, { value }])) }), values = (p: ReturnType<typeof project>) => play(p, visit(), [1]).last.values;
const point = (v: Record<string, Value>) => ({ t: v.Transform as unknown as Transform | Transform[], h: v.Height as number | number[] });
test('a land goes through Erode and Biomes, and each changes only what is its own', () => {
  const v = values(project({ l: given('land', { Kind: 'Islands', Seed: 7, Size: 2000, Height: 0.5 }), e: given('erode', { Strength: 0.25 }), b: given('biomes', { 'Snow Line': 0, Plants: { r: 1, g: 0.5, b: 0 } }) }, 'l.Land > e.Land; e.Land > b.Land')), l = landIn(v['0/b']!.Land)!;
  assert.deepEqual([l.form, l.size, l.height, l.strength, l.biomes.snow, l.biomes.trees, l.biomes.plants], [{ kind: 'islands', seed: 7, valleys: 0.22 }, 2000, 0.5, 0.25, 0, 0.5, { r: 1, g: 0.5, b: 0 }]);
  assert.equal(landIn(v['0/l']!.Land)!.strength, 1, 'it has rained on a Land by itself');
});
test('without a wire each of them has mountains', () => { const v = values(project({ e: n('erode'), b: n('biomes'), p: n('world-point') })); assert.equal(landIn(v['0/e']!.Land)!.form.kind, 'mountains'); assert.equal(landIn(v['0/b']!.Land)!.form.kind, 'mountains'); assert.equal(point(v['0/p']!).h, groundAt(LAND, 0, 0).y); });
test('WorldPoint: one place gives one, lists give lists, the longest counts, and an empty one gives none', () => {
  const v = values(project({ a: given('world-point', { X: 100, Z: -50, Above: 3 }), x: given('linear-spread', { Count: 5, Width: 1000 }), b: given('world-point', { Z: 200 }), none: given('linear-spread', { Count: 0 }), c: n('world-point') }, 'x.Values > b.X; none.Values > c.X'));
  const a = point(v['0/a']!), b = point(v['0/b']!), y = groundAt(LAND, 100, -50).y + 3; assert.equal(a.h, y); assert.deepEqual((a.t as Transform).m, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 100, y, -50, 1]);
  assert.equal((b.t as Transform[]).length, 5); (b.t as Transform[]).forEach((t, k) => { assert.equal(t.m[14], 200); assert.equal(t.m[13], (b.h as number[])[k]); assert.equal(t.m[13], groundAt(LAND, t.m[12]!, 200).y); });
  assert.deepEqual([v['0/c']!.Transform, v['0/c']!.Height], [[], []]);
});
test('Lean: what stands there leans as the ground does, and is as large as before', () => {
  const m = (point(values(project({ a: given('world-point', { X: 700, Z: 300, Lean: 1 }) }))['0/a']!).t as Transform).m, g = groundAt(LAND, 700, 300), l = Math.hypot(g.sx, 1, g.sz); assert.ok(Math.hypot(g.sx, g.sz) > 0.05);
  for (const [k, w] of [-g.sx / l, 1 / l, -g.sz / l].entries()) assert.ok(Math.abs(m[4 + k]! - w) < 1e-9);
  for (const c of [0, 4, 8]) assert.ok(Math.abs(Math.hypot(m[c]!, m[c + 1]!, m[c + 2]!) - 1) < 1e-9); assert.ok(Math.abs(m[0]! * m[4]! + m[1]! * m[5]! + m[2]! * m[6]!) < 1e-9);
});
test('the ground follows Height and Strength without a jump, and the middle stays where it is', () => {
  let was: number | null = null; for (let k = 0; k <= 200; k++) { const l: LandNow = { ...LAND, height: 0.5 + k / 200, strength: k / 100 }, y = groundAt(l, 640, -900).y; if (was !== null) assert.ok(Math.abs(y - was) < 12, `${k}: ${y - was}`); was = y; assert.ok(Math.abs(groundAt(l, 0, 0).y) < 60); }
});
test('the same land is counted once, whoever asks', () => assert.equal(landPlan({ ...LAND.form }), landPlan(LAND.form)));
