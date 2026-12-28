// TableObject, image by image: what it says of a thing that comes, stands, moves, turns and goes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIBRARY, TABLE_OBJECT } from '@artlux/ix-contracts';
import type { NodeCtx, ObjectPose, Point, Value } from '@artlux/ix-contracts';
import { OBJECTS_CODE, shortWay } from '../src/objects.ts';

function node(first: ObjectPose[] = [], set: Record<string, Value> = {}) {
  const def = OBJECTS_CODE[TABLE_OBJECT]!, all = { ...Object.fromEntries((LIBRARY[TABLE_OBJECT]!.set ?? []).map(p => [p.name, p.value!])), Object: 'stone', ...set }, fired: string[] = [];
  let m: unknown = null, t = 1000, touches: Point[] = [];
  const image = (objects: ObjectPose[], ms = 20) => {
    t += ms; const ctx = { t, dt: ms, set: all, events: [], objects, things: { stone: { name: 'Stone', width: 100, depth: 60 } }, touches, table: { width: 1660, height: 930 } } as unknown as NodeCtx;
    const r = def.update(ctx, {}, m); m = JSON.parse(JSON.stringify(r.memory)); fired.push(...(r.fire ?? []).map(f => f.pin)); return r.out as Record<string, any>;
  };
  return { image, fired, touch: (l: Point[]) => { touches = l; }, first: image(first) };
}
const stone = (x: number, y = 400, angle = 0): ObjectPose[] => [{ object: 'stone', at: { x, y }, angle }];

test('it comes and goes: one event each, and the last place stays', () => {
  const k = node(); assert.equal(k.first.Here, false); assert.deepEqual(k.fired, []);
  let o = k.image(stone(300)); assert.deepEqual([o.Here, o.At, k.fired], [true, { x: 300, y: 400 }, ['Placed']]);
  k.image(stone(300)); assert.deepEqual(k.fired, ['Placed']);
  o = k.image([]); assert.deepEqual([o.Here, o.At, o.Moving, k.fired], [false, { x: 300, y: 400 }, false, ['Placed', 'Lifted']]);
  k.image([{ object: 'cup', at: { x: 1, y: 1 }, angle: 0 }]); assert.equal(k.fired.length, 2, 'another thing is not this one');
});
test('one that stands there at the start was not put down just now, but it can be lifted', () => {
  const k = node(stone(300)); assert.equal(k.first.Here, true); assert.deepEqual(k.fired, []); k.image([]); assert.deepEqual(k.fired, ['Lifted']);
});
test('turns are counted over the top, and begin again when it is put down again', () => {
  const k = node(stone(300, 400, 350)); let o = k.image(stone(300, 400, 10)); assert.ok(Math.abs(o.Turns - 20 / 360) < 1e-9); assert.equal(o.Angle, 10);
  for (let a = 10; a <= 730; a += 30) o = k.image(stone(300, 400, a % 360)); assert.ok(o.Turns > 2); k.image([]); o = k.image(stone(300, 400, 90)); assert.equal(o.Turns, 0);
  assert.equal(shortWay(350, 10), 20); assert.equal(shortWay(10, 350), -20);
});
test('a tremble is no movement; a slow pull is one', () => {
  const k = node(stone(300)); for (let i = 0; i < 100; i++) assert.equal(k.image(stone(300 + (i % 2), 400, i % 2)).Moving, false);
  let some = false; for (let i = 0; i < 100; i++) some ||= k.image(stone(300 + i * 0.2)).Moving; assert.ok(some); for (let i = 0; i < 30; i++) k.image(stone(320)); assert.equal(k.image(stone(320)).Moving, false);
});
test('a finger near its edge; and places in the units of a picture', () => {
  const k = node(stone(300)); k.touch([{ x: 405, y: 400 }]); assert.equal(k.image(stone(300)).Near, true); k.touch([{ x: 415, y: 400 }]); assert.equal(k.image(stone(300)).Near, false); k.touch([{ x: 300, y: 400 }]); assert.equal(k.image([]).Near, false);
  const p = node(stone(830, 465), { Units: 'Picture' }).first.At; assert.ok(Math.abs(p.x) < 1e-9 && Math.abs(p.y) < 1e-9);
});
