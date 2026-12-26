// node --test packages/ix-draw/test/texture-fx.test.ts: the numbers behind the texture effects, without a window. The pictures: texture-fx.cjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DRAW } from '@artlux/ix-contracts';
import { THROUGH } from '../src/core/picture.ts';
import { reach, smears } from '../src/shaders/steps.ts';

test('growing: each drawing goes as far as it can without a hole, and ends exactly where it should', () => {
  for (const far of [0.3, 1, 2, 5, 17.4, 100, 45]) {
    const steps = reach(far); assert.ok(Math.abs(steps.reduce((a, b) => a + 2 * b, 0) - far) < 1e-2, `${far}: ${steps}`);
    // One bright pixel, drawn again and again: every whole place up to `far` is bright, none beyond.
    let on = new Set([0]); for (const o of steps) { const next = new Set<number>(); for (const x of on) for (const k of [-2, -1, 0, 1, 2]) next.add(x + k * o); on = next; }
    const l = [...on].sort((a, b) => a - b); for (let i = 1; i < l.length; i++) assert.ok(l[i]! - l[i - 1]! <= 1 + 1e-6, `${far}: a hole at ${l[i]}`);
  }
  assert.deepEqual(reach(0), []); assert.ok(reach(1e9).length <= 6);
});
test('smears: 8 places for each drawing, as many drawings as the longest smear needs, 4 at most', () => { assert.deepEqual([0, 1, 8, 9, 64, 65, 512, 513, 1e9].map(smears), [1, 1, 1, 2, 2, 3, 3, 4, 4]); });
test('fingers: what is not a number, or far outside, never makes a place that is not a number', () => {
  for (const use of ['mirror', 'twirl', 'ripple', 'bulge', 'lens', 'polar', 'tiles', 'wipe']) for (const v of [NaN, Infinity, -1e9, 0, null, undefined]) {
    const k = `artlux/${use}-fx@1`, i = Object.fromEntries(DRAW[k]!.in.map(p => [p.name, p.kind === 'number' ? v as number : p.kind === 'point' ? { x: v as number, y: 0 } : p.value ?? null]));
    for (const at of [{ x: 0, y: 0 }, { x: 300, y: -200 }]) for (const t of THROUGH[k]!(i, at, 1.6, 1.6)) assert.ok(Number.isFinite(t.at.x + t.at.y), `${use} ${v}: ${JSON.stringify(t)}`);
  }
});
