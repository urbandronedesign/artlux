// The list of an SDF thing without a graphics card: nothing is written twice, colour makes no new cells, the box is around all that can be seen, and the distance is never more than `lies` allows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { List } from '../src/sdf/list.ts';
import { Field } from '../src/sdf/measure.ts';
import { random } from './page/sdf-formulas-cases.ts';
import { chance, garden, group, leaf, many } from './page/sdf-trees.ts';

test('the same tree again changes nothing; a value makes new cells, a colour does not', () => {
  const l = new List(); assert.equal(l.write(garden()), true); const v = l.version; assert.equal(l.write(garden()), false); assert.equal(l.version, v);
  assert.equal(l.write(garden(0.1)), true); assert.ok(l.version > v); const one = (c: string) => group([leaf('sphere', [1, 0, 0, 0], [0, 0, 0], { colour: c })]); l.write(one('#ff0000')); const w = l.version; assert.equal(l.write(one('#00ff00')), true); assert.equal(l.version, w);
});
test('nothing, too many, and too deep', () => {
  const l = new List(); l.write(null); assert.equal(l.shapes, 0); l.write(group([])); assert.equal(l.shapes, 0);
  l.write(many(300)); assert.equal(l.shapes, 256); assert.match(l.said.join(), /at most 256 shapes/); l.write(many(4)); assert.deepEqual([...l.said], []);
  let t = group([leaf('box', [1, 1, 1, 0], [0, 0, 0]), leaf('sphere', [1, 0, 0, 0], [1, 0, 0])], { skin: [{ op: 'round', a: [0.1, 0, 0, 0] }] }); for (let i = 0; i < 6; i++) t = group([t, leaf('sphere', [1, 0, 0, 0], [i, 0, 0])], { skin: [{ op: 'round', a: [0.1, 0, 0, 0] }] }); l.write(t); assert.match(l.said.join(), /deep in each other/);
});
test('what is outside the box is outside the thing, and a step of distance / lies goes through no wall', () => {
  const r = random(5); let seen = 0;
  for (let s = 1; s <= 150; s++) {
    const t = chance(s, 14), l = new List(), f = new Field(t, 1e6); l.write(t); const far = Math.max(l.half.length(), 1) * 2;
    for (let i = 0; i < 200; i++) {
      const p = [0, 1, 2].map(k => l.mid.getComponent(k) + (r() * 2 - 1) * (i % 3 ? l.half.getComponent(k) : far)) as [number, number, number], d = f.distance(...p), out = p.some((v, k) => Math.abs(v - l.mid.getComponent(k)) > l.half.getComponent(k));
      if (!l.shapes || out) { assert.ok(d > 0, `tree ${s}: a wall outside the box at ${p}`); continue; }
      if (d <= 0) continue; seen++;
      const w = [r() - 0.5, r() - 0.5, r() - 0.5], n = Math.hypot(...w) || 1, step = d / l.lies * 0.999, q = p.map((v, k) => v + w[k]! / n * step) as [number, number, number]; if (q.every((v, k) => Math.abs(v - l.mid.getComponent(k)) <= l.half.getComponent(k))) assert.ok(f.distance(...q) > -1e-9, `tree ${s}: through a wall from ${p}`);
    }
  }
  assert.ok(seen > 5000, `${seen}`);
});
