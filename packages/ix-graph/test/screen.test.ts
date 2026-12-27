// WorldToScreen: what it gives in one image, what the page is told, and that a late place is carried on to now. That it agrees with the real camera: tests/interactive/app-to-screen.test.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Order, Project, Value } from '@artlux/ix-contracts';
import { drawn, evaluateFrame, nothingDrawn, registry, startFrame } from '../src/index.ts';
import { n, project, visit } from './help.ts';

const place = (x: number, y: number, z: number): Value => ({ kind: 'transform', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1] }), given = (use: string, i: Record<string, Value>) => n(use, { in: Object.fromEntries(Object.entries(i).map(([k, value]) => [k, { value }])) });
const gave = (l: Value, node = 's', run = 0) => ({ kind: 'gave', run, node, values: { '#places': l } }) as unknown as Order;
function film(p: Project | ((t: number) => Project), times: number[], orders: Record<number, Order[]> = {}) {
  let s = startFrame(), d = nothingDrawn(); return times.map(t => { const q = typeof p === 'function' ? p(t) : p, f = evaluateFrame(q, registry, visit(), s, { t, orders: orders[t] ?? [], pucks: [], touches: [] }), r = drawn(f.values, { keys: ['0/r'] }, d, t); s = f.state; d = r.state; return { v: f.values['0/s'] as Record<string, any>, told: [...r.all.keys()].sort(), problems: f.problems }; });
}
const close = (a: number, b: number, d = 0.01) => assert.ok(Math.abs(a - b) <= d, `${a} is not ${b}`);

test('places of the graph: the camera of the same image counts, not that of the image before', () => {
  const p = (x: number) => project({ c: given('camera', { X: x, Y: 0, Z: 1000, 'Target X': x, Angle: 90 }), s: given('world-to-screen', { Points: [place(0, 100, 0), place(0, 0, 500), place(5000, 0, 0), place(0, 0, 2000)] }), r: n('renderer-3d') }, 'c.Camera > s.Camera'), f = film(t => p(t === 1 ? 0 : 100), [1, 2]);
  const a = f[0]!.v, b = f[1]!.v; close(a.At[0].x, 0); close(a.At[0].y, -50); close(a.Scale[0], 0.5); close(a.Scale[1], 1); close(b.At[0].x, -50); close(b.At[1].x, -100); assert.deepEqual(a.Seen, [true, true, false, false]); close(a.Distance[1], 500); assert.ok(Math.hypot(a.At[3].x, a.At[3].y) < 1e6 && a.Scale[3] === 0, 'behind the eye: no place, no size');
  assert.deepEqual(f[0]!.told, ['0/r'], 'the page has nothing to do for places that the graph knows'); assert.deepEqual(f.flatMap(x => x.problems), []);
});
test('nothing wired, a number that is none, flat places, a Group around it', () => {
  const v = film(project({ s: given('world-to-screen', {}), r: n('renderer-3d') }), [1])[0]!.v; assert.deepEqual([v.At, v.Seen, v.Scale, v.Distance], [[], [], [], []]);
  const w = film(project({ c: given('camera', { Y: 0, Z: 1000, Angle: 90 }), s: given('world-to-screen', { Points: [place(100, 0, 0), { x: 200, y: 0 }], Transform: { kind: 'transform', m: [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 10, 20, 0, 1] } }), r: n('renderer-3d') }, 'c.Camera > s.Camera'), [1])[0]!.v; close(w.At[0].x, 105); close(w.At[0].y, -10); close(w.At[1].x, 205);
});
test('a place without a size, as LookUp gives it for a name that nobody has, is not seen, and keeps its row', () => {
  const lost: Value = { kind: 'transform', m: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1] }, v = film(project({ s: given('world-to-screen', { Points: [place(0, 0, 0), lost, place(9, 0, 0)] }), r: n('renderer-3d') }), [1])[0]!.v;
  assert.deepEqual(v.Seen, [true, false, true]);
});
test('places that only the page knows: it is told of the node while its Flock is in a picture, and what comes back late is carried on to now', () => {
  const p = project({ f: n('flock'), b: n('sphere'), k: n('copy-to-points'), s: given('world-to-screen', { Count: 2 }), c: given('camera', { Y: 0, Z: 1000, Angle: 90 }), r: n('renderer-3d'), other: given('world-to-screen', {}), alone: n('flock') }, 'f.Points > k.Points; b.Entity > k.Entities; k.Entity > r.Scene; f.Points > s.Points; c.Camera > s.Camera; alone.Points > other.Points');
  const f = film(p, [1000, 1017, 1033, 5000], { 1017: [gave([['0/f', 1000, 100, 0, 0, 600, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0]])] });
  assert.ok(f[0]!.told.includes('0/s') && !f[0]!.told.includes('0/other') && !f[0]!.told.includes('0/alone'), f[0]!.told.join()); assert.deepEqual(f[0]!.v.At, []);
  close(f[1]!.v.At[0].x, 50 + 0.3 * 17); close(f[2]!.v.At[0].x, 50 + 0.3 * 33); close(f[3]!.v.At[0].x, 50 + 0.3 * 100, 0.01); assert.deepEqual(f[1]!.v.Seen, [true, false], 'the second is gone');
  assert.deepEqual(f.flatMap(x => x.problems), []);
});
