// What may be kept and shared (convert.ts): only plain JSON passes, all of it is then frozen, and each object is looked at once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_COPIES } from '@artlux/ix-contracts';
import type { PinSpec, Value } from '@artlux/ix-contracts';
import { evaluateFrame, registry } from '../src/index.ts';
import { allOf, BAD, convert, cut, made, plain } from '../src/convert.ts';
import { play, project, visit } from './help.ts';

const deep = (v: unknown): boolean => typeof v !== 'object' || v === null || Object.isFrozen(v) && Object.values(v).every(deep);
const list = (kind: PinSpec['kind'], more: Partial<PinSpec> = {}): PinSpec => ({ name: 'x', kind, many: true, ...more }) as PinSpec;

test('nothing passes that a save would change, however deep, also below what is frozen already', () => {
  class Own { x = 1; }
  for (const no of [NaN, Infinity, -Infinity, undefined, new Map(), new Set(), new Own(), new Date(0), () => 1, 1n, Symbol('x')]) {
    for (const [how, v] of [['alone', no], ['in an object', { a: no }], ['in a list', [1, no]], ['deep', { a: [{ b: no }] }], ['in a frozen object', Object.freeze({ a: no })], ['deep in frozen ones', Object.freeze({ a: Object.freeze([Object.freeze({ b: no })]) })], ['below a frozen top', Object.freeze({ a: { b: no } })]] as const)
      for (const turn of [1, 2]) assert.equal(plain(v), false, `${String(no)} ${how}, asked ${turn} times`);
  }
});

test('what passes is frozen all the way down, also what was frozen only at the top', () => {
  for (const v of [{ a: { b: [1, { c: 2 }] } }, Object.freeze({ a: { b: [1, { c: 2 }] } }), Object.freeze([[1], { a: {} }]), Object.assign(Object.create(null) as object, { a: [1] })]) {
    assert.ok(plain(v)); assert.ok(deep(v)); assert.ok(plain(v));
  }
});

test('one bad thing inside does not make the rest of it bad, nor the bad one good', () => {
  const good = { a: 1 }, all = [good, { b: NaN }];
  assert.equal(plain(all), false); assert.ok(plain(good)); assert.equal(plain(all), false);
});

test('the first part of a list, and a list turned for a pin, say nothing about the list itself', () => {
  const bad = [1, new Map()] as unknown as Value[];
  cut(bad); assert.equal(plain(bad), false); assert.equal(convert(bad, list('number')), BAD);
});

test('an object that stands in a thousand places is looked at once', () => {
  let looks = 0; const shared = new Proxy({ a: 1 }, { ownKeys(t) { looks++; return Reflect.ownKeys(t); } });
  assert.ok(plain(Array.from({ length: 1000 }, () => ({ shared })))); const once = looks;
  assert.ok(plain({ again: [shared, shared] })); assert.equal(looks, once);
  looks = 0; const frozen = Object.freeze({ shared: new Proxy(Object.freeze({ a: 1 }), { ownKeys(t) { looks++; return Reflect.ownKeys(t); } }) });
  assert.ok(plain(frozen)); const first = looks; assert.ok(plain([frozen, frozen.shared, frozen])); assert.equal(looks, first);
});

test('a long list is cut and turned once, and its kind is kept', () => {
  const l = made(Array.from({ length: MAX_COPIES + 5 }, (_, i) => i), 'number'), pin = list('number', { max: 3 });
  assert.ok(plain(l) && Object.isFrozen(l) && allOf(l, 'number') && !allOf(l, 'point'));
  assert.equal(cut(l), cut(l)); assert.equal(cut(l).length, MAX_COPIES);
  assert.equal(convert(l, pin), convert(l, pin)); assert.deepEqual((convert(l, pin) as number[]).slice(0, 6), [0, 1, 2, 3, 3, 3]);
  assert.equal(convert(l, list('number')), l); assert.ok(allOf(l, 'number'));
});

test('no trace is left for a save, a copy or a comparison', () => {
  const v = { a: [1, { b: 2 }] }; assert.ok(plain(v));
  assert.equal(JSON.stringify(v), '{"a":[1,{"b":2}]}'); assert.deepEqual(structuredClone(v), v); assert.deepEqual(Object.getOwnPropertySymbols(v), []); assert.deepEqual(v, { a: [1, { b: 2 }] });
});

test('what the code of a node gives, frozen only at the top, is refused in every image; what is good goes on', () => {
  const bad = Object.freeze({ a: Object.freeze([1, { b: NaN }]) }), good = Object.freeze({ a: [1, { b: 2 }] });
  for (const [v, there] of [[bad, false], [Object.freeze({ m: new Map() }), false], [good, true]] as const) {
    const use = 'mine/gives@1', reg = { ...registry, [use]: { use, name: 'Gives', category: 'Test', about: '', tags: [], in: [], out: [{ name: 'X', kind: 'list' as const }], update: () => ({ out: { X: [v] as unknown as Value } }) } } as unknown as typeof registry;
    const p = project({ t: { use, at: [0, 0] } }), { last, problems } = play(p, visit(), [1, 2, 3], { reg });
    for (const x of [last, evaluateFrame(p, reg, visit(), last.state, { t: 4, orders: [], pucks: [], touches: [] })]) { const got = x.values['0/t']?.X; assert.equal(JSON.stringify(got) === JSON.stringify([v]) && deep(got), there); assert.ok(deep(got ?? null)); }
    assert.equal(problems.length > 0, !there);
  }
});
