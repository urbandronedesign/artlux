// Points on surfaces and things on points, without a graphics card. What it looks like: test/scatter-real.cjs and `test/look.cjs scatter`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DRAW, MAX_COPIES, type Value } from '@artlux/ix-contracts';
import type { Ctx } from '../src/api.ts';
import type { Copies, Entity, Shape } from '../src/three-d/entity.ts';
import { threeD } from '../src/three-d/index.ts';
import { pointsOf, type Points } from '../src/three-d/points.ts';
import { Scatter, type Batch, type Form } from '../src/three-d/scatter.ts';
import { Stage } from '../src/three-d/stage.ts';

const at = (x: number, y = 0, z = 0, s = 1) => ({ kind: 'transform' as const, m: [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, x, y, z, 1] }), turned = (q: THREE.Euler, x = 0, y = 0, z = 0, s = new THREE.Vector3(1, 1, 1)) => ({ kind: 'transform' as const, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(q), s).toArray() as number[] }), part = threeD();
/** As in three-d.test.ts: names on wires are the things themselves. */
function node<T = Points>(use: string, more: Record<string, unknown> = {}) {
  const m = part.makers.find(m => m.use === `artlux/${use}@1`)!, said: string[] = [], outs: Record<string, unknown> = {};
  const ctx = { problem: (t: string) => { said.push(t); }, copies() {}, own: (x: unknown) => x, all: (v: unknown) => (Array.isArray(v) ? v : v == null ? [] : [v]).filter(x => x != null), get: (v: unknown) => v ?? null, picture: () => null, file: () => null, out: (p: string, v: unknown) => { outs[p] = v; }, emit() {} } as unknown as Ctx;
  const input = { ...Object.fromEntries([...DRAW[m.use]!.in, ...DRAW[m.use]!.set ?? []].map(p => [p.name, p.value])), ...more } as Record<string, Value>, state = m.make(ctx, input), set = (i: Record<string, unknown> = {}) => { said.length = 0; Object.assign(input, i); m.update(ctx, state, { ...input }); return m.gives(state) as T; };
  set(); return { get it() { return m.gives(state) as T; }, set, said, outs, state };
}
const thing = (use: string, more = {}) => node<Shape>(use, more).it as Entity, P = (p: Points, k: number) => new THREE.Vector3().fromArray(p.m, k * 16 + 12), axis = (p: Points, k: number, c: number) => new THREE.Vector3().fromArray(p.m, k * 16 + c * 4), near = (a: number, b: number, by: number, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`), first = (p: Points, n: number) => Array.from(p.m.subarray(0, n * 16));
const meshes = (s: Stage) => s.root.children as THREE.InstancedMesh[], grid = (n: number, height: (x: number, z: number) => number): Form => { const p = new Float32Array((n + 1) ** 2 * 3), index = new Uint32Array(n * n * 6); for (let a = 0, k = 0; a <= n; a++) for (let b = 0; b <= n; b++) { p[k++] = b / n; p[k++] = height(b / n, a / n); p[k++] = a / n; } for (let a = 0, k = 0; a < n; a++) for (let b = 0; b < n; b++) { const i = a * (n + 1) + b; for (const v of [0, n + 1, 1, 1, n + 1, n + 2]) index[k++] = i + v; } return { p, n: null, uv: null, index, start: 0, count: index.length }; };
const once = (form: Form): Batch => ({ form, m: new Float32Array(new THREE.Matrix4().elements), count: 1 });

test('evenly by area: each side of a long box gets its share, also when all of it is stretched', () => {
  for (const [x, y, z, t] of [[900, 100, 50, null], [100, 100, 100, turned(new THREE.Euler(0.4, 0.7, 1), 5, 6, 7, new THREE.Vector3(3, 0.2, 1))]] as const) {
    const n = MAX_COPIES, p = node('scatter', { Entities: [thing('box', { 'Size X': x, 'Size Y': y, 'Size Z': z, Transform: t })], Count: n }).it; assert.equal(p.count, n);
    const back = new THREE.Matrix4().fromArray(t?.m ?? new THREE.Matrix4().elements).invert(), s = t ? [3, 0.2, 1] : [1, 1, 1], side = [y * s[1]! * z * s[2]!, x * s[0]! * z * s[2]!, x * s[0]! * y * s[1]!], all = 2 * (side[0]! + side[1]! + side[2]!), got = [0, 0, 0, 0, 0, 0];
    for (let k = 0; k < n; k++) { const v = P(p, k).applyMatrix4(back), r = [v.x / x * 2, v.y / y * 2, v.z / z * 2], a = r.map(Math.abs), i = a.indexOf(Math.max(...a)); near(a[i]!, 1, 1e-4, 'on a side'); got[i * 2 + +(r[i]! > 0)]!++; }
    // Four times the deviation that chance has by itself.
    got.forEach((g, i) => { const want = n * side[i >> 1]! / all; near(g, want, 4 * Math.sqrt(want) + 1, `side ${i} of ${got}`); });
  }
});
test('evenly by area: a ball by its height, and a net whose parts are very different', () => {
  const p = node('scatter', { Entities: [thing('sphere', { Radius: 300, Detail: 128 })], Count: MAX_COPIES }).it, belts = new Array<number>(10).fill(0);
  // The area of a ball between two heights depends only on their distance.
  for (let k = 0; k < p.count; k++) { const v = P(p, k); near(v.length(), 300, 0.4, 'on the ball'); belts[Math.min(9, Math.floor((v.y / 300 + 1) * 5))]!++; near(axis(p, k, 1).dot(v.normalize()), 1, 1e-3, 'straight out'); } belts.forEach(b => near(b, 1000, 130, `${belts}`));
  // Two triangles: one a thousand times as large as the other, and one without any area.
  const f: Form = { p: [0, 0, 0, 0, 0, 10, 100, 0, 0, 200, 0, 0, 200, 0, 1, 201, 0, 0, 5, 5, 5, 5, 5, 5, 5, 5, 5], n: null, uv: null, index: null, start: 0, count: 9 }, s = new Scatter(); s.on([once(f)], 1, 0); const g = s.give(20_000, 180, null); let small = 0; for (let k = 0; k < g.count; k++) { assert.ok(g.m[k * 16 + 13] === 0); if (g.m[k * 16 + 12]! >= 200) small++; } near(small, 20, 18);
});
test('every kind of shape, a Group with copies, the back and the inside of nothing: all points lie on a triangle, and stand off it', () => {
  const shapes = ['box', 'sphere', 'plane', 'cylinder', 'torus', 'capsule', 'quad', 'curve-3d'].map(u => thing(u, u === 'box' ? { Round: 30 } : u === 'torus' ? { Part: 0.6 } : {})), group = node<Entity>('group-3d', { Entities: [thing('box'), thing('sphere', { Transform: at(0, 300) })], Transform: [at(-500), turned(new THREE.Euler(1, 2, 3), 500)] }).it;
  for (const e of [...shapes, group]) {
    const p = node('scatter', { Entities: [e], Count: 200 }).it, s = new Stage(); s.hints = true; s.hang([e]); s.scene.updateMatrixWorld(true); assert.equal(p.count, 200);
    const tris: THREE.Triangle[] = []; for (const m of meshes(s)) for (let i = 0; i < m.count; i++) { const M = new THREE.Matrix4(); m.getMatrixAt(i, M); const q = m.geometry.attributes.position!, x = m.geometry.index, v = (k: number) => new THREE.Vector3().fromBufferAttribute(q, x ? x.getX(k) : k).applyMatrix4(M); for (let k = 0; k < (x?.count ?? q.count); k += 3) tris.push(new THREE.Triangle(v(k), v(k + 1), v(k + 2))); }
    for (let k = 0; k < p.count; k += 7) {
      const v = P(p, k), c = new THREE.Vector3(); let far = Infinity, of = tris[0]!; for (const t of tris) { const d = t.closestPointToPoint(v, c).distanceTo(v); if (d < far) { far = d; of = t; } } assert.ok(far < 0.02, `${far} away`);
      assert.ok(of.getNormal(new THREE.Vector3()).dot(axis(p, k, 1)) > 0.8, 'outwards'); for (const [a, b] of [[0, 1], [1, 2], [0, 2]] as const) near(axis(p, k, a).dot(axis(p, k, b)), 0, 1e-5); near(axis(p, k, 0).cross(axis(p, k, 1)).dot(axis(p, k, 2)), 1, 1e-4, 'right-handed, size 1');
    }
    s.dispose();
  }
});
test('the same seed gives the same points; a Count that grows adds at the end; another seed is another set', () => {
  const e = [thing('torus')], a = node('scatter', { Entities: e, Count: 50, Distance: 5 }), few = first(a.it, 50); assert.deepEqual(first(node('scatter', { Entities: e, Count: 50, Distance: 5 }).it, 50), few);
  const more = a.set({ Count: 400 }); assert.equal(more.count, 400); assert.deepEqual(first(more, 50), few); assert.deepEqual([...more.ids], Array.from({ length: 400 }, (_, k) => k)); assert.deepEqual(first(a.set({ Count: 50 }), 50), few); assert.notDeepEqual(first(a.set({ Seed: 1 }), 50), few); assert.deepEqual(first(a.set({ Seed: 0 }), 50), few);
  // Known numbers: a visit that is played again on another PC, or in another year, has the same picture.
  assert.deepEqual(first(node('scatter', { Entities: [thing('box')], Count: 1 }).it, 1).slice(12, 15).map(v => Math.round(v * 100) / 100), KNOWN);
});
const KNOWN = [22.57, 53.23, -100];
test('a distance is kept, a full surface gives fewer and Found says how many, and the end does not depend on Count', () => {
  const e = [thing('plane', { Width: 400, Height: 400 })], a = node('scatter', { Entities: e, Count: 300, Distance: 15 }), p = a.it; assert.equal(p.count, 300); let least = Infinity; for (let i = 0; i < p.count; i++) for (let k = 0; k < i; k++) least = Math.min(least, P(p, i).distanceTo(P(p, k))); assert.ok(least >= 14.999, `${least}`);
  const full = a.set({ Distance: 40, Count: 5000 }); assert.ok(full.count > 65 && full.count < 125, `${full.count}`); assert.deepEqual(a.said, [], 'that is what Distance is for'); assert.equal(a.outs.Found, full.count); assert.equal(a.set({ Count: 9000 }).count, full.count); a.set({ Distance: 0, Count: 10 }); assert.deepEqual(a.said, []);
  // Across two things that touch, too.
  const two = node('scatter', { Entities: [thing('box'), thing('box', { Transform: at(200) })], Count: 2000, Distance: 30 }).it; least = Infinity; for (let i = 0; i < two.count; i++) for (let k = 0; k < i; k++) least = Math.min(least, P(two, i).distanceTo(P(two, k))); assert.ok(least >= 29.99);
});
test('what only moves or turns carries its points without looking at the surface again', () => {
  const box = node<Shape>('box', { 'Size X': 500 }), row = (n: { state: unknown }) => (n.state as { row: Scatter }).row.times;
  for (const Distance of [0, 20]) {
    const a = node('scatter', { Entities: [box.set({ Transform: null, 'Size X': 500 })], Count: 200, Distance }), was = a.it, before = Array.from({ length: 200 }, (_, k) => P(was, k)); assert.equal(a.set(), was, 'nothing changed: the same object'); let last = was;
    for (let k = 1; k <= 60; k++) { const t = turned(new THREE.Euler(k * 0.1, k * 0.2, 0), k * 10, k, 0); box.set({ Transform: t }); const now = a.set(), M = new THREE.Matrix4().fromArray(t.m); assert.notEqual(now, last); for (const i of [0, 77, 199]) { assert.ok(P(now, i).distanceTo(before[i]!.clone().applyMatrix4(M)) < 0.01); assert.ok(axis(now, i, 0).dot(axis(last, i, 0)) > 0.9, 'no sudden turn'); } last = now; }
    assert.equal(row(a), 1);
    // Larger all over: without a distance the shares are the same.
    box.set({ Transform: at(0, 0, 0, 2) }); a.set(); assert.equal(row(a), Distance ? 2 : 1); box.set({ Transform: null, 'Size X': 501 }); a.set(); assert.equal(row(a), Distance ? 3 : 2);
  }
  // Two things that move against each other: with a distance that is another surface.
  const ball = node<Shape>('sphere'), a = node('scatter', { Entities: [box.it, ball.it], Count: 50 }), b = node('scatter', { Entities: [box.it, ball.it], Count: 50, Distance: 10 }); ball.set({ Transform: at(5) }); a.set(); b.set(); assert.deepEqual([row(a), row(b)], [1, 2]);
});
test('Slope is asked of the world: who turns away goes, who turns up comes, and nobody else moves', () => {
  const ball = node<Shape>('sphere', { Radius: 200 }), a = node('scatter', { Entities: [ball.it], Count: 300, Slope: 60 }), p = a.it; assert.equal(p.count, 300); for (let k = 0; k < p.count; k++) assert.ok(axis(p, k, 1).y >= 0.4999); const at0 = new Map([...p.ids].map((id, k) => [id, P(p, k)]));
  ball.set({ Transform: turned(new THREE.Euler(0.05, 0, 0)) }); const q = a.set(), M = new THREE.Matrix4().makeRotationX(0.05); let stay = 0; q.ids.forEach((id, k) => { const v = at0.get(id); if (v) { stay++; assert.ok(v.clone().applyMatrix4(M).distanceTo(P(q, k)) < 0.01); } }); assert.ok(stay > 270, `${stay}`);
  assert.equal(node('scatter', { Entities: [thing('plane')], Slope: 0 }).it.count, 100); const wall = node('scatter', { Entities: [thing('plane', { Facing: 'Front' })], Slope: 45 }); assert.equal(wall.it.count, 0); assert.match(wall.said[0]!, /^No surface is left/); assert.equal(wall.outs.Found, 0);
  const cap = node('scatter', { Entities: [thing('sphere')], Slope: 10, Count: 1000 }); assert.equal(cap.it.count, 1000);
});
test('a picture says where: a point stays or goes by itself', () => {
  const s = new Scatter(), f: Form = { ...grid(4, () => 0), uv: Array.from({ length: 25 }, (_, k) => [k % 5 / 4, Math.floor(k / 5) / 4]).flat() }; s.on([once(f)], 3, 0); const half = s.give(1000, 180, u => u < 0.5 ? 1 : 0); assert.equal(half.count, 1000); for (let k = 0; k < 1000; k++) assert.ok(half.m[k * 16 + 12]! <= 0.5);
  const soft = s.give(4000, 180, u => u); let right = 0; for (let k = 0; k < 4000; k++) if (soft.m[k * 16 + 12]! > 0.5) right++; near(right, 3000, 120); assert.equal(s.give(10, 180, () => 0).count, 0);
});
test('nothing, lights, broken and empty surfaces, a mirror: no points or good ones, never a wrong number', () => {
  assert.equal(node('scatter').it.count, 0); const l = node('scatter', { Entities: [thing('point-light')] }); assert.match(l.said[0]!, /A light has no surface/); assert.equal(node('scatter', { Entities: [thing('box', { Transform: [] })] }).it.count, 0); assert.deepEqual(node('scatter', { Entities: [thing('box', { 'Size X': 0, 'Size Y': 0, 'Size Z': 0 })] }).said.length <= 1, true);
  for (const more of [{ Size: [] }, { Colour: [] }, { Enabled: false }, { Count: 0 }, { Count: -5 }]) { const n = node('scatter', { Entities: [thing('box')], ...more }); assert.equal(n.it.count, 0, JSON.stringify(more)); assert.deepEqual(n.said, []); }
  for (const [p, n] of [[[NaN, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0], 6], [[0, 0, 0, 0, 0, 0, 0, 0, 0], 3], [[0, 0, 0], 1], [[], 0]] as const) { const s = new Scatter(); s.on([once({ p: [...p], n: null, uv: null, index: null, start: 0, count: n })], 0, 0); const g = s.give(100, 180, null); assert.equal(g.count, n === 6 ? 100 : 0); assert.ok(g.m.every(Number.isFinite)); }
  const mirror = node('scatter', { Entities: [thing('sphere', { Transform: turned(new THREE.Euler(), 0, 0, 0, new THREE.Vector3(-1, 1, 1)) })], Count: 50 }).it; for (let k = 0; k < 50; k++) assert.ok(axis(mirror, k, 1).dot(P(mirror, k)) > 0, 'its outside stays outside');
  for (const Entities of [[thing('box', { Transform: at(NaN) })], [thing('box', { Transform: at(1e30) })], [thing('box', { 'Size X': 1e-9 })]]) assert.ok(node('scatter', { Entities }).it.m.every(Number.isFinite));
});
test('a net of two million triangles, and ten thousand things: how long it takes', () => {
  const big = grid(1000, (x, z) => 0.05 * Math.sin(x * 30) * Math.cos(z * 30)), s = new Scatter(), go = (name: string, f: () => unknown) => { const t = performance.now(); f(); const ms = performance.now() - t; console.log(`  ${name}: ${ms.toFixed(1)} ms`); return ms; };
  assert.ok(go('2,000,000 triangles, 10,000 points, the first time', () => { s.on([once(big)], 0, 0); assert.equal(s.give(10_000, 180, null).count, 10_000); }) < 3000); go('moved: 10,000 points', () => { s.on([{ form: big, m: new Float32Array(at(5).m), count: 1 }], 0, 0); s.give(10_000, 180, null); }); assert.equal(s.times, 1);
  const ball = thing('sphere'), t = new Array<number>(); for (const [n, Distance] of [[1000, 0], [10_000, 0], [1000, 4], [10_000, 2]] as const) { t.push(go(`a ball, ${n} points${Distance ? ', with a distance' : ''}`, () => { assert.equal(node('scatter', { Entities: [ball], Count: n, Distance }).it.count, n); })); } assert.ok(Math.max(...t) < 1500);
  const many = thing('box', { Transform: Array.from({ length: 10_000 }, (_, k) => at(k % 100 * 300, 0, Math.floor(k / 100) * 300, 0.2 + k % 7 / 7)) }); go('10,000 boxes, 10,000 points', () => { assert.equal(node('scatter', { Entities: [many], Count: 10_000 }).it.count, 10_000); }); go('no side looks up: it comes to an end', () => { assert.equal(node('scatter', { Entities: [thing('plane', { Facing: 'Front' })], Slope: 45 }).it.count, 0); });
});

// ── Things on points ──
const copies = (more: Record<string, unknown>) => node<Copies>('copy-to-points', more), mats = (e: Entity) => { const s = new Stage(); s.hang([e]); return s; };
test('one copy on each point, standing on the surface along its normal; Offset, Size and Turn', () => {
  const p = node('scatter', { Entities: [thing('sphere', { Radius: 300 })], Count: 40 }).it, box = thing('box', { 'Size X': 20, 'Size Y': 60, 'Size Z': 20 }), a = copies({ Entities: [box], Points: p }), m = () => a.it.sets[0]!.m;
  assert.equal(a.it.sets.length, 1); const s = mats(a.it), mesh = meshes(s)[0]!; assert.equal(meshes(s).length, 1); assert.equal(mesh.count, 40);
  const M = new THREE.Matrix4(); for (let k = 0; k < 40; k++) { mesh.getMatrixAt(k, M); const foot = new THREE.Vector3(0, -0.5, 0).applyMatrix4(M), head = new THREE.Vector3(0, 0.5, 0).applyMatrix4(M); assert.ok(foot.distanceTo(P(p, k)) < 0.01, 'its foot is at the point'); near(head.length() - foot.length(), 60, 0.2); }
  a.set({ 'On Foot': false }); near(new THREE.Vector3().fromArray(m(), 12).distanceTo(P(p, 0)), 0, 1e-3); a.set({ Offset: 50 }); near(new THREE.Vector3().fromArray(m(), 12).length() - P(p, 0).length(), 50, 0.1); a.set({ Offset: 0, Size: [1, 3] }); near(new THREE.Vector3().fromArray(m(), 16).length(), 3, 1e-4); near(new THREE.Vector3().fromArray(m(), 32).length(), 1, 1e-4);
  a.set({ Size: 1, Turn: 90 }); near(new THREE.Vector3().fromArray(m(), 0).dot(axis(p, 0, 2)), 1, 1e-4, 'clockwise, seen from outside'); s.dispose();
  // A movement of the thing itself is kept, and a turned one stands on its corner.
  const up = copies({ Entities: [thing('sphere', { Radius: 10, Transform: at(0, 25) })] }).it.sets[0]!; near(up.m[13]!, 10, 0.01); const lean = copies({ Entities: [thing('box', { 'Size X': 100, 'Size Y': 100, 'Size Z': 100, Transform: turned(new THREE.Euler(0, 0, Math.PI / 4)) })] }).it.sets[0]!; near(lean.m[13]!, 70.71, 0.01);
  // A Group stands as it was made.
  near(copies({ Entities: [node<Entity>('group-3d', { Entities: [thing('box')] }).it] }).it.sets[0]!.m[13]!, 0, 1e-6);
});
test('Upright: up for everybody, and still turned with the ground', () => {
  const ball = node<Shape>('sphere', { Radius: 300 }), s = node('scatter', { Entities: [ball.it], Count: 60, Slope: 100 }), a = copies({ Entities: [thing('cylinder')], Points: s.it, Upright: true }), x = (k: number) => new THREE.Vector3().fromArray(a.it.sets[0]!.m, k * 16), was = Array.from({ length: 60 }, (_, k) => x(k));
  for (let k = 0; k < 60; k++) near(a.it.sets[0]!.m[k * 16 + 5]!, 1, 1e-5); ball.set({ Transform: turned(new THREE.Euler(0, 1, 0)) }); a.set({ Points: s.set() }); for (let k = 0; k < 60; k++) assert.ok(x(k).distanceTo(was[k]!.applyAxisAngle(new THREE.Vector3(0, 1, 0), 1)) < 1e-3);
});
test('chance belongs to the number of a point: the same again, and the others stay when some go', () => {
  const s = node('scatter', { Entities: [thing('plane')], Count: 500 }), things = [thing('box'), thing('sphere'), thing('cylinder')], a = copies({ Entities: things, Points: s.it, 'Random Size': 0.5, 'Random Turn': 1 }), size = (m: Float32Array, k: number) => Math.hypot(m[k * 16]!, m[k * 16 + 1]!, m[k * 16 + 2]!), all = () => new Map(a.it.sets.flatMap(q => [...q.ids].map((id, k) => [id, `${a.it.sets.indexOf(q)} ${[...q.m.subarray(k * 16, k * 16 + 12)]}`] as const)));
  assert.equal(a.it.sets.length, 3); assert.equal(a.it.sets.reduce((n, q) => n + q.count, 0), 500); for (const q of a.it.sets) { near(q.count, 167, 50); for (let k = 0; k < q.count; k++) assert.ok(size(q.m, k) >= 0.499 && size(q.m, k) <= 1.501); }
  const was = all(); a.set({ Points: s.set({ Count: 200 }) }); for (const [id, v] of all()) assert.equal(v, was.get(id)); a.set({ Seed: 2 }); assert.notEqual(all().get(0), was.get(0));
  a.set({ Choose: 'In turn', Points: s.set({ Count: 9 }) }); assert.deepEqual(a.it.sets.map(q => [...q.ids]), [[0, 3, 6], [1, 4, 7], [2, 5, 8]]);
});
test('colours: a list on the material goes over the points, a list of the thing itself goes on, the colour of a point lies over it', () => {
  const pbr = (Colour: unknown) => node<never>('pbr-material', { Colour }).it, R = { r: 1, g: 0, b: 0 }, G = { r: 0, g: 1, b: 0 }, B = { r: 0, g: 0, b: 1 }, row = (n: number) => Array.from({ length: n }, (_, k) => at(k * 10)), seen = (e: Entity) => { const s = mats(e), m = meshes(s), c = m[0]!.instanceColor?.array ?? [], out = Array.from({ length: m[0]!.count }, (_, k) => Array.from(c.slice(k * 3, k * 3 + 3)).join('')); assert.equal(m.length, 1); s.dispose(); return out.join(' '); };
  assert.equal(seen(copies({ Entities: [thing('box', { Material: pbr([R, G, B]) })], Points: row(5) }).it), '100 010 001 100 010');
  assert.equal(seen(copies({ Entities: [thing('box', { Material: pbr([R, G, B]), Transform: [at(0), at(0, 5)] })], Points: row(3) }).it), '100 010 001 100 010 001');
  assert.equal(seen(node<Entity>('group-3d', { Transform: [at(0), at(5)], Entities: [copies({ Entities: [thing('box', { Material: pbr([R, G]) })], Points: row(2) }).it] }).it), '100 010 100 010');
  const s = node('scatter', { Entities: [thing('plane')], Count: 4, Colour: [R, { r: 1, g: 1, b: 1 }] }).it; assert.equal(seen(copies({ Entities: [thing('box')], Points: s }).it), '100 111 100 111'); assert.equal(seen(copies({ Entities: [thing('box', { Material: pbr([{ r: 1, g: 1, b: 1 }, { r: 1, g: 1, b: 1 }, { r: 0, g: 1, b: 1 }]) })], Points: s }).it), '100 111 000 111');
});
test('a finger learns the number of the point, whichever thing stands there; what comes after goes on from there', () => {
  const things = [thing('box'), node<Entity>('group-3d', { Entities: [thing('sphere'), thing('cylinder', { Transform: [at(0), at(9)] })], Transform: [at(0), at(1)] }).it], c = copies({ Entities: things, Points: [0, 1, 2, 3].map(k => at(k * 500)), Choose: 'In turn' }).it, t = node<Entity>('touch-3d', { Entities: [c, thing('capsule')] }), s = new Stage(true); s.hang([t.it]);
  const which = (type: string) => { const m = meshes(s).find(m => m.geometry.type.startsWith(type))!; return Array.from({ length: m.count }, (_, i) => s.hit(m, i)!.holds[0]!.which); }; assert.deepEqual(which('Box'), [0, 2]); assert.deepEqual(which('Sphere'), [1, 1, 3, 3]); assert.deepEqual(which('Cylinder'), [1, 1, 1, 1, 3, 3, 3, 3]); assert.deepEqual(which('Capsule'), [4]);
  // A Touchable on each point: it tells one from the other.
  const inner = node<Entity>('touch-3d', { Entities: [thing('box', { Transform: [at(0), at(9)] })] }).it; s.hang([copies({ Entities: [inner], Points: [at(0), at(500)] }).it]); assert.deepEqual(which('Box'), [0, 1, 2, 3]); s.dispose();
});
test('points of other nodes: Transforms, flat places, several; and points where Transforms go', () => {
  const ctx = { get: (v: unknown) => v } as unknown as Ctx, flat = pointsOf(ctx, [{ x: 10, y: 20 }, { x: 30, y: 40 }])!; assert.deepEqual([flat.count, flat.m[12], flat.m[13], flat.m[14], flat.m[5]], [2, 10, 0, 20, 1]); assert.equal(pointsOf(ctx, [])!.count, 0); assert.equal(pointsOf(ctx, null), null); assert.equal(pointsOf(ctx, at(7))!.m[12], 7); const list = [at(1)]; assert.equal(pointsOf(ctx, list as never), pointsOf(ctx, list as never), 'read once'); assert.equal(pointsOf(ctx, 'x')!.count, 1);
  const p = node('scatter', { Entities: [thing('plane')], Count: 3 }).it, two = pointsOf(ctx, [p, p] as never)!; assert.deepEqual([...two.ids], [0, 1, 2, 3, 4, 5]);
  for (const use of ['box', 'quad', 'group-3d', 'copy-to-points']) { const e = node<Entity>(use, { Transform: p, ...(use.includes('-') && { Entities: [thing('box')] }) }).it, s = new Stage(); s.hints = true; s.hang([e]); assert.equal(meshes(s)[0]!.count, 3, use); near(meshes(s)[0]!.instanceMatrix.array[12]!, p.m[12]!, 1e-3); s.dispose(); }
  assert.equal(node<Shape>('box', { Transform: node('scatter').it }).it.copies, 0, 'points that are not there yet are no copy, not one in the middle');
  assert.equal(copies({ Entities: [thing('box')] }).it.sets[0]!.count, 1); assert.equal(copies({}).it.sets.length, 0); assert.equal(copies({ Entities: [thing('box')], Points: [] }).it.sets.length, 0); for (const k of ['Size', 'Turn', 'Offset']) assert.equal(copies({ Entities: [thing('box')], [k]: [] }).it.sets.length, 0);
  const much = copies({ Entities: [thing('box', { Transform: Array.from({ length: 1000 }, () => at(0)) })], Points: Array.from({ length: 1000 }, () => at(0)) }); assert.equal(much.it.sets[0]!.count, 300); assert.match(much.said[0]!, /only the first 300 of 1000/);
  assert.equal(node('scatter', { Entities: [copies({ Entities: [thing('box')], Points: p }).it], Count: 30 }).it.count, 30, 'points on copies on points');
});
test('the numbers of a point for the patch: by its number, and the next one when it is hidden', () => {
  const a = node('scatter', { Entities: [thing('sphere')], Count: 20, Index: 3 }); near(a.outs.X as number, P(a.it, 3).x, 1e-3); near(a.outs.Y as number, P(a.it, 3).y, 1e-3); a.set({ Index: 23 }); near(a.outs.X as number, P(a.it, 3).x, 1e-3); a.set({ Index: -1 }); near(a.outs.Z as number, P(a.it, 19).z, 1e-3);
  a.set({ Slope: 40, Index: 1 }); const k = [...a.it.ids].findIndex(id => id >= 1); near(a.outs.X as number, P(a.it, k).x, 1e-3); a.set({ Entities: [] }); assert.deepEqual([a.outs.Found, a.outs.X], [0, 0]);
});
