import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Drawn } from '@artlux/ix-contracts';
import { createLess, createWhole } from '../src/table-page/less.ts';

const place = (x: number) => ({ kind: 'transform' as const, m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, -0, 1] });
const many = (n: number, x = 0) => Array.from({ length: n }, (_, i) => place(i + x)), node = (id: string, i: Record<string, unknown>, set = {}) => ({ run: 0, node: id, use: 'artlux/model-file@1', in: i, set, since: 1 }) as unknown as Drawn;

test('a list that did not change is sent once, and stays the same one on the page', () => {
  const less = createLess(), page = createWhole(), hear = (l: Drawn[], gone: string[] = []) => { const m = structuredClone(less.say(l, gone)); return { m, d: page(m, gone) }; }, l = many(500), short = many(3);
  const a = hear([node('a', { Transform: l, Time: 1, Few: short }), node('b', { Time: 5 })]); assert.deepEqual(a.d, [node('a', { Transform: l, Time: 1, Few: short }), node('b', { Time: 5 })]);
  const b = hear([node('a', { Transform: l, Time: 2, Few: short }, { Shadow: true })]); assert.deepEqual(Object.keys(b.m[0]!.in), ['Time']); assert.deepEqual(b.d, [node('a', { Transform: l, Time: 2, Few: short }, { Shadow: true })]); assert.equal(b.d[0]!.in.Transform, a.d[0]!.in.Transform);
  const c = hear([node('a', { Transform: many(400, 7), Time: 2, Few: short })]); assert.deepEqual(c.d[0]!.in.Transform, many(400, 7)); assert.equal('part' in c.d[0]!, false);
  // Another set of inputs, a node that was gone, a page that begins again: all of it.
  assert.equal(hear([node('a', { Transform: l })]).m[0]!.part, undefined); assert.equal(hear([], ['0/a']).d.length, 0); assert.equal(hear([node('a', { Transform: l })]).m[0]!.part, undefined);
  assert.equal(less.say([node('a', { Transform: l })], [])[0]!.part, true); less.forget(); assert.equal(less.say([node('a', { Transform: l })], [])[0]!.part, undefined);
  const mixed = [...many(40), null]; assert.deepEqual(hear([node('c', { Transform: mixed })]).d[0]!.in.Transform, mixed);
});
