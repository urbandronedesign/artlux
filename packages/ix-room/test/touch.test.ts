import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Layer } from '@artlux/ix-contracts';
import { wayOn, waysTo } from '../src/touch.ts';

const size = { width: 1920, height: 1080 }, wide = 1000 * 1920 / 1080;
const scene = (node: string, more: Partial<Layer> = {}, w = 1920, h = 1080): Layer => ({ key: `scene:0/${node}`, picture: { kind: 'scene', run: 0, node, width: w, height: h }, opacity: 1, ...more }), film: Layer = { key: 'film:a', picture: { kind: 'film', player: 'a', file: 'assets/a.mp4', time: 0, playing: true }, opacity: 1 };
const put = (x: number, y: number, k = 1, turn = 0) => { const c = Math.cos(turn) * k, s = Math.sin(turn) * k; return { kind: 'transform' as const, m: [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, x, 0, y, 1] }; };
const nodes = (l: Layer[], x = 0, y = 0) => waysTo(l, { x, y }, size).map(w => w.node), near = (a: { x: number; y: number }, x: number, y: number) => assert.ok(Math.hypot(a.x - x, a.y - y) < 1e-6, JSON.stringify(a));

test('the one in front first; what covers the whole screen ends it, what only lies over lets a finger through', () => {
  assert.deepEqual(nodes([scene('a'), scene('b', { over: true })]), ['b', 'a']); assert.deepEqual(nodes([scene('a'), scene('b')]), ['b']); assert.deepEqual(nodes([scene('a'), film]), []); assert.deepEqual(nodes([scene('a'), { ...film, over: true }]), ['a']);
  assert.deepEqual(nodes([scene('a'), scene('b', { opacity: 0.4 })]), ['a'], 'in a fade the one that is seen more'); assert.deepEqual(nodes([scene('a'), scene('b', { opacity: 0.6 })]), ['b']); assert.deepEqual(nodes([]), []);
});
test('moved, turned and smaller: the place in its own picture, and nothing beside it', () => {
  const l = [scene('a', { transform: put(300, 100, 0.5, Math.PI / 2) })]; near(waysTo(l, { x: 300, y: 100 }, size)[0]!.at, 0, 0); near(waysTo(l, { x: 300, y: 150 }, size)[0]!.at, 100, 0); assert.deepEqual(waysTo(l, { x: -300, y: 100 }, size), []);
  near(wayOn(l, { x: 300, y: 1100 }, size, 0, 'a')!, 2000, 0); assert.equal(wayOn(l, { x: 0, y: 0 }, size, 0, 'b'), null); assert.equal(wayOn([scene('a', { opacity: 0 })], { x: 0, y: 0 }, size, 0, 'a'), null);
  assert.deepEqual(nodes([scene('a', { transform: put(0, 0, 0) })]), []);
});
test('a picture of another shape is stretched over the screen, and so are its units', () => { near(waysTo([scene('a', {}, 1000, 1000)], { x: wide / 2, y: 250 }, size)[0]!.at, 500, 250); });
