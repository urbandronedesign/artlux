// Crowds without a graphics card: the sums of the processor, which are also what the card is compared with in test/crowd-real.cjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DRAW, MAX_POINTS, type Value } from '@artlux/ix-contracts';
import type { Ctx } from '../src/api.ts';
import { matricesOf, told, type Job } from '../src/three-d/card.ts';
import { byDepth, thingOf, touch } from '../src/three-d/crowd-touch.ts';
import { boxOf, moveOf, MOVES, seatsOf, type Crowd } from '../src/three-d/crowd.ts';
import type { Copies, Entity } from '../src/three-d/entity.ts';
import { threeD } from '../src/three-d/index.ts';
import type { Points } from '../src/three-d/points.ts';
import { begin, next } from '../src/three-d/scatter.ts';

const part = threeD();
function node<T>(use: string, more: Record<string, unknown> = {}) {
  const m = part.makers.find(m => m.use === `artlux/${use}@1`)!, said: string[] = [], outs: Record<string, unknown> = {};
  const ctx = { problem: (t: string) => { said.push(t); }, copies() {}, own: (x: unknown) => x, all: (v: unknown) => (Array.isArray(v) ? v : v == null ? [] : [v]).filter(x => x != null), get: (v: unknown) => v ?? null, picture: () => null, file: () => null, out: (p: string, v: unknown) => { outs[p] = v; }, emit() {} } as unknown as Ctx;
  const input = { ...Object.fromEntries([...DRAW[m.use]!.in, ...DRAW[m.use]!.set ?? []].map(p => [p.name, p.value])), ...more } as Record<string, Value>, state = m.make(ctx, input), set = (i: Record<string, unknown> = {}) => { said.length = 0; Object.assign(input, i); m.update(ctx, state, { ...input }); return m.gives(state) as T; };
  set(); return { get it() { return m.gives(state) as T; }, set, said, outs };
}
const at = (x: number, y = 0, z = 0) => ({ kind: 'transform' as const, m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1] }), turned = (e: THREE.Euler, x = 0, y = 0, z = 0) => ({ kind: 'transform' as const, m: new THREE.Matrix4().makeRotationFromEuler(e).setPosition(x, y, z).toArray() as number[] });
const near = (a: ArrayLike<number>, b: ArrayLike<number>, by: number, what = '') => { assert.equal(a.length, b.length); for (let k = 0; k < a.length; k++) if (!(Math.abs(a[k]! - b[k]!) <= by)) assert.fail(`${what} number ${k}: ${a[k]} is not ${b[k]}`); }, sets = (e: Entity) => (e as Copies).sets, dice = (() => { let k = 0; return () => { begin(99, k++); return next(); }; })();
const ball = (more = {}) => node<Entity>('sphere', { Radius: 300, ...more }), box = (more = {}) => node<Entity>('box', { 'Size X': 10, 'Size Y': 40, 'Size Z': 10, ...more }).it;

/** As CopyToPoints counted before there were crowds, kept to compare with. */
function before(m: Float32Array, ids: Uint32Array, o: { seed: number; size: number; turn: number; offset: number; vary: number; spin: number; upright: boolean; lift: number }): Float32Array {
  const out = m.slice(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), S = new THREE.Vector3(), P = new THREE.Vector3();
  for (let k = 0; k < ids.length; k++) {
    const i = k * 16; begin(o.seed + 0x5bd1, ids[k]!); next(); const b = next(), c = next(), f = Math.max(0, o.size) * (1 + o.vary * (b * 2 - 1)) || 1e-4, angle = -(o.turn + o.spin * c * 360) * Math.PI / 180, tall = Math.hypot(out[i + 4]!, out[i + 5]!, out[i + 6]!) || 1, n = [out[i + 4]! / tall, out[i + 5]! / tall, out[i + 6]! / tall];
    if (o.upright) { M.fromArray(out, i).decompose(P, Q, S); const l = Math.hypot(Q.y, Q.w), y = l > 1e-6 ? Q.y / l : 0, w = l > 1e-6 ? Q.w / l : 1, c = w * w - y * y, s = 2 * w * y; out.set([c * S.x, 0, -s * S.x, 0, 0, S.y, 0, 0, s * S.z, 0, c * S.z], i); }
    const co = Math.cos(angle) * f, si = Math.sin(angle) * f; for (let r = 0; r < 3; r++) { const x = out[i + r]!, y = out[i + 4 + r]! * f, z = out[i + 8 + r]!; out[i + r] = x * co - z * si; out[i + 4 + r] = y; out[i + 8 + r] = x * si + z * co; out[i + 12 + r]! += y * o.lift + n[r]! * o.offset; }
  }
  return out;
}
test('the places are those that CopyToPoints always gave, with every setting and wherever the ground went', () => {
  const s = ball(), p = node<Points>('scatter', { Entities: [s.it], Count: 2000 });
  for (const t of [null, at(50, -20, 7), turned(new THREE.Euler(0.4, 1.7, -2), 10, 20, 30)]) for (const upright of [false, true]) for (const o of [{ seed: 0, size: 1, turn: 0, offset: 0, vary: 0, spin: 0 }, { seed: 7, size: 1.7, turn: 33, offset: 12, vary: 0.6, spin: 1 }]) {
    s.set({ Transform: t }); const pts = p.set(), e = node<Entity>('copy-to-points', { Entities: [box()], Points: pts, Seed: o.seed, Size: o.size, Turn: o.turn, Offset: o.offset, 'Random Size': o.vary, 'Random Turn': o.spin, Upright: upright }).it;
    near(sets(e)[0]!.m, before(pts.m, pts.ids, { ...o, upright, lift: 20 }), 2e-3, JSON.stringify({ upright, t: !!t, ...o }));
  }
});
test('a ground that moves or turns lays no points again, and they are where a new one would lay them', () => {
  const s = ball(), p = node<Points>('scatter', { Entities: [s.it], Count: 1500, Seed: 4 }), first = p.it;
  for (const t of [at(5, 6, 7), turned(new THREE.Euler(1, 2, 3), 100, -50, 4)]) { s.set({ Transform: t }); const q = p.set(); assert.equal(q.base, first.base, 'the same numbers on the card'); near(q.m, node<Points>('scatter', { Entities: [s.it], Count: 1500, Seed: 4 }).it.m, 2e-3); }
  s.set({ Transform: null }); near(p.set().m, first.m, 1e-4);
  s.set({ Radius: 200 }); assert.notEqual(p.set().base, first.base, 'another size is other points'); assert.equal(p.it.over, null);
  // Slope is asked of the world: around the vertical nothing changes, a tilt lays them again.
  const h = ball(), q = node<Points>('scatter', { Entities: [h.it], Count: 800, Slope: 60 }), was = q.it.base; h.set({ Transform: turned(new THREE.Euler(0, 1, 0)) }); assert.equal(q.set().base, was); h.set({ Transform: turned(new THREE.Euler(0.5, 0, 0)) }); assert.notEqual(q.set().base, was);
  // Two grounds, and only one of them moves.
  const a = ball(), b = ball({ Transform: at(900) }), two = node<Points>('scatter', { Entities: [a.it, b.it], Count: 500 }), old = two.it.base; a.set({ Transform: at(0, 50) }); assert.notEqual(two.set().base, old);
});
test('a movement: none at Amount 0, another for each, the foot of a blade stays, no jump in time or when a value changes', () => {
  const p = node<Points>('scatter', { Entities: [node<Entity>('plane', { Width: 900, Height: 900 }).it], Count: 400 }).it, still = p.m.slice();
  for (const Move of MOVES.slice(1, 5)) {
    const m = node<Points>('move-points', { Points: p, Move, Amount: 0, Time: 3.3 }), go = (i: Record<string, unknown>) => m.set(i).m.slice(); near(go({}), still, 1e-3, `${Move} at 0`);
    const a = go({ Amount: 30 }); let most = 0, foot = 0; for (let k = 0; k < p.count; k++) { const d = Math.hypot(a[k * 16 + 12]! - still[k * 16 + 12]!, a[k * 16 + 13]! - still[k * 16 + 13]!, a[k * 16 + 14]! - still[k * 16 + 14]!); foot = Math.max(foot, d); for (let j = 0; j < 12; j++) most = Math.max(most, Math.abs(a[k * 16 + j]! - still[k * 16 + j]!)); }
    if (Move === 'Wind') { assert.ok(foot < 1e-3 && most > 0.2, `${foot} ${most}`); } else assert.ok(foot > 15 && foot < 53, `${Move} ${foot}`);
    // A hundredth of a second, a little more of anything, and another speed after three hours: nobody moves far.
    let last = go({ Time: 10_800 }); for (const i of [{ Time: 10_800.01 }, { Speed: 1.7 }, { Speed: 0.2 }, { Amount: 30.2 }, { Scale: 400.4 }, { Direction: 0.2 }, { Speed: 3 }, { Time: 10_800.015 }]) { const now = go(i); near(now, last, 1, `${Move} ${JSON.stringify(i)}`); last = now; }
    // By its lasting number: with half of the points the others move as before.
    const half = node<Points>('scatter', { Entities: [node<Entity>('plane', { Width: 900, Height: 900 }).it], Count: 200 }).it; near(node<Points>('move-points', { Points: half, Move, Amount: 30, Time: 5 }).it.m, node<Points>('move-points', { Points: p, Move, Amount: 30, Time: 5 }).it.m.subarray(0, 200 * 16), 1e-6);
  }
  const m = node<Points>('move-points', { Points: p, Enabled: false }); assert.equal(m.it, p); assert.equal(node<Points | null>('move-points').it, null);
  let q = p; for (let k = 0; k < 4; k++) q = node<Points>('move-points', { Points: q }).it; const five = node<Points>('move-points', { Points: q }); assert.equal(five.it, q); assert.match(five.said[0]!, /Only 4 movements/);
  // Upright takes the ground away, not the wind; and moved points go where Transforms go.
  const e = node<Entity>('copy-to-points', { Entities: [box()], Points: m.set({ Enabled: true, Amount: 40 }), Upright: true }).it; assert.ok(sets(e)[0]!.m[5]! < 0.98); assert.equal((node<{ copies: number }>('box', { Transform: m.it }).it).copies, 400);
});
const crowdOf = (n: number, more: Partial<Crowd> = {}): Crowd => { const m = new Float32Array(n * 16), q = new THREE.Matrix4(); for (let k = 0; k < n; k++) q.makeRotationFromEuler(new THREE.Euler(dice() * 7, dice() * 7, dice() * 7)).setPosition(dice() * 800 - 400, dice() * 200, dice() * 800 - 400).toArray(m, k * 16); return { seats: seatsOf(m, Uint32Array.from({ length: n }, (_, k) => k), null, 3, null, n), over: null, own: null, size: 1.2, turn: 0.3, offset: 9, most: 1.2, far: 9, vary: 0.5, spin: 1, upright: false, lift: 4, moves: [], ...more }; }, OVER = new Float32Array(turned(new THREE.Euler(0.3, 1, 2), 40, 50, 60).m);
test('the shell around a crowd holds every copy, whatever moves, and is not much too large', () => {
  const g = new THREE.BoxGeometry(6, 30, 8).translate(3, 10, 0); g.computeBoundingSphere(); const s = g.boundingSphere!, inner = { m: new Float32Array(turned(new THREE.Euler(0, 0, 1), 5, 6, 7).m), count: 1 };
  for (const moves of [[], ...[1, 2, 3, 4].map(k => [moveOf(k, 40, 150, 20, 0.7)]), [1, 2, 3, 4].map(k => moveOf(k, 40, 150, 20, 1.3))]) for (const over of [null, OVER]) {
    const c = crowdOf(3000, { over, moves }), b = boxOf(c, thingOf(inner, s), new THREE.Box3()), real = new THREE.Box3(), all = matricesOf({ crowd: c, outer: null, inner, look: null, order: null }), M = new THREE.Matrix4(); for (let k = 0; k < 3000; k++) real.union(new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute).applyMatrix4(M.fromArray(all, k * 16)));
    assert.ok(b.containsBox(real), 'all inside'); const a = b.getSize(new THREE.Vector3()).length(), r = real.getSize(new THREE.Vector3()).length(); assert.ok(a < r * 1.75, `${a} for ${r}`);
  }
});
test('the copy under a finger is the one that a look at all of them finds, also when they move; and clear things from back to front', () => {
  const g = new THREE.BoxGeometry(8, 30, 8); g.computeBoundingSphere(); const material = new THREE.MeshBasicMaterial(), n = 2000, inner = { m: new Float32Array([...at(0, 20).m, ...at(0, -20).m]), count: 2 }, outer = { m: new Float32Array([...at(-500).m, ...turned(new THREE.Euler(0, 1, 0), 500).m]), count: 2 };
  let hits = 0; for (const moves of [[], [moveOf(1, 30, 200, 0, 0.4), moveOf(3, 25, 200, 0, 0.4)]]) for (const order of [null, 'sorted'] as const) {
    const crowd = crowdOf(n, { over: OVER, moves }), one = order !== null, j: Job = { crowd, outer: one ? null : outer, inner: one ? { m: inner.m.slice(0, 16), count: 1 } : inner, look: null, order: one ? byDepth(crowd.seats.a, n, 0.2, 0.3, 0.9, null) : null }, all = matricesOf(j), count = all.length / 16, plain = new THREE.InstancedMesh(g, material, count), mine = new THREE.InstancedMesh(g, material, 0); (plain.instanceMatrix.array as Float32Array).set(all); for (const m of [plain, mine]) { m.matrixWorld.makeRotationX(0.2).setPosition(3, 4, 5); }
    if (j.order) { let last = -Infinity; for (const k of j.order) { const d = crowd.seats.a[k * 16 + 12]! * 0.2 + crowd.seats.a[k * 16 + 13]! * 0.3 + crowd.seats.a[k * 16 + 14]! * 0.9; assert.ok(d > last - 0.05, 'from back to front'); last = Math.max(last, d); } assert.equal(new Set(j.order).size, n); }
    for (let t = 0; t < 60; t++) { const ray = new THREE.Raycaster(new THREE.Vector3(0, 100, 2500), new THREE.Vector3(dice() * 0.5 - 0.25, dice() * 0.2 - 0.1, -1).normalize()), sort = (l: THREE.Intersection[]) => l.sort((a, b) => a.distance - b.distance || a.instanceId! - b.instanceId!).map(h => `${h.instanceId} ${h.distance.toFixed(2)}`), a: THREE.Intersection[] = [], b: THREE.Intersection[] = []; plain.raycast(ray, a); touch(mine, j, ray, b); hits += a.length; assert.deepEqual(sort(b), sort(a)); }
    // The number that others count with: part after part for each point.
    const seen = new Set<number>(); for (let k = 0; k < count; k++) seen.add(told(j, k)); assert.equal(seen.size, count); if (!one) assert.deepEqual([told(j, 0), told(j, 5), told(j, n), told(j, 2 * n + 3)], [0, 10, 1, 2 * (n + 3)]);
  }
  assert.ok(hits > 200, `${hits}`);
});
test('100,000 points: laid once; what changes afterwards costs the processor next to nothing', () => {
  const s = ball({ Radius: 400 }), p = node<Points>('scatter', { Entities: [s.it], Count: MAX_POINTS }), w = node<Points>('move-points', { Points: p.it, Time: 1 }), c = node<Entity>('copy-to-points', { Entities: [box()], Points: w.it, 'Random Size': 0.4 }), took: number[] = []; assert.equal(p.outs.Found, MAX_POINTS);
  for (let k = 0; k < 40; k++) { s.set({ Transform: at(k) }); const t = process.hrtime.bigint(); w.set({ Points: p.set(), Time: k * 0.02 }); c.set({ Points: w.it, Turn: k, Size: 1 + k / 100 }); took.push(Number(process.hrtime.bigint() - t) / 1e6); }
  took.sort((a, b) => a - b); console.log(`  the source moves, the wind blows, all turn: ${took[20]!.toFixed(2)} ms`); /* The fifth fastest of 40: a busy PC only makes a time longer, and slow code makes all of them long. */ assert.ok(took[4]! < 3, `${took[4]}`); assert.equal(sets(c.it)[0]!.count, MAX_POINTS);
});
