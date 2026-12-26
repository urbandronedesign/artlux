// Places that push the copies away: how they lean and go, and above all how they come back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DRAW, type Value } from '@artlux/ix-contracts';
import type { Ctx } from '../src/api.ts';
import { matricesOf } from '../src/three-d/card.ts';
import { awayOf, boxOf, LEAN, PUSH, seatsOf, type Crowd } from '../src/three-d/crowd.ts';
import type { Copies, Entity } from '../src/three-d/entity.ts';
import { threeD } from '../src/three-d/index.ts';
import type { Points } from '../src/three-d/points.ts';
import { MOST_SPOTS, Trails, type Place } from '../src/three-d/spots.ts';

const part = threeD();
function node<T>(use: string, more: Record<string, unknown> = {}) {
  const m = part.makers.find(m => m.use === `artlux/${use}@1`)!, said: string[] = [], now = { t: 0, dt: 16, seed: 1 }; let waits = false;
  const ctx = { now, run: 0, node: use, problem: (t: string) => { said.push(t); }, wait() {}, goOn: () => { waits = true; }, copies() {}, own: (x: unknown) => x, all: (v: unknown) => (Array.isArray(v) ? v : v == null ? [] : [v]).filter(x => x != null), get: (v: unknown) => v ?? null, picture: () => null, file: () => null, out() {}, emit() {} } as unknown as Ctx;
  const input = { ...Object.fromEntries([...DRAW[m.use]!.in, ...DRAW[m.use]!.set ?? []].map(p => [p.name, p.value])), ...more } as Record<string, Value>, state = m.make(ctx, input), set = (i: Record<string, unknown> = {}, ms = 0) => { said.length = 0; waits = false; now.dt = ms || 16; now.t += ms; Object.assign(input, i); m.update(ctx, state, { ...input }); return m.gives(state) as T; };
  set(); return { get it() { return m.gives(state) as T; }, get waits() { return waits; }, set, said, /** As it plays: again only when something is new or it waits. */ run(ms: number, i: Record<string, unknown> = {}, each = 1000 / 60) { let first = true; for (let t = 0; t < ms - 1e-6; t += each) { if (first || waits) set(first ? i : {}, each); else now.t += each; first = false; } return m.gives(state) as T; } };
}
const at = (x: number, y = 0, z = 0) => ({ kind: 'transform' as const, m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1] }), flat = (x: number, y: number) => ({ x, y });
const grid = (n = 21, step = 40) => Array.from({ length: n * n }, (_, k) => at((k % n - (n - 1) / 2) * step, 0, (Math.floor(k / n) - (n - 1) / 2) * step));
/** The largest change of any number of any place. */
const most = (a: Float32Array, b: Float32Array): number => { let m = 0; for (let k = 0; k < a.length; k++) m = Math.max(m, Math.abs(a[k]! - b[k]!)); return m; }, spot = (p: Points, k: number) => [p.m[k * 16 + 12]!, p.m[k * 16 + 13]!, p.m[k * 16 + 14]!] as const, up = (p: Points, k: number) => [p.m[k * 16 + 4]!, p.m[k * 16 + 5]!, p.m[k * 16 + 6]!] as const;
const points = node<Points>('move-points', { Points: grid(), Enabled: false }).it, still = points.m.slice(), move = (Move: string, more = {}) => node<Points>('move-points', { Points: points, Move, Amount: Move === 'Lean Away' ? 60 : 80, Reach: 200, ...more });

test('without a place nothing moves, and nobody asks again', () => {
  for (const Move of ['Lean Away', 'Push Away']) for (const Places of [[], null, [null], [{ x: NaN, y: 0 }], ['a']]) { const m = move(Move, { Places }); assert.ok(most(m.it.m, still) < 1e-4); assert.ok(!m.waits); assert.deepEqual(m.said, []); }
  const wind = node<Points>('move-points', { Points: points, Time: 3 }), was = wind.it.m.slice(); wind.set({ Places: [flat(0, 0)], Reach: 20, Strength: -3, Return: 9 }); assert.equal(most(wind.it.m, was), 0, 'the other movements do not know these inputs'); assert.ok(!wind.waits);
});
test('Lean Away leans each copy from its foot, away from the place; Push Away moves it along the surface; softly to the edge of Reach', () => {
  const lean = move('Lean Away', { Places: [flat(5, 5)] }), push = move('Push Away', { Places: [flat(5, 5)] }); lean.run(1000); push.run(1000); assert.ok(!lean.waits && !push.waits, 'it rests');
  let moved = 0; for (let k = 0; k < points.count; k++) {
    const [x, , z] = spot(points, k), dx = x - 5, dz = z - 5, r = Math.hypot(dx, dz), [ux, uy, uz] = up(lean.it, k), p = spot(push.it, k); assert.deepEqual(spot(lean.it, k), spot(points, k), 'its foot stays'); assert.ok(Math.abs(Math.hypot(ux, uy, uz) - 1) < 1e-5);
    if (r >= 200) { assert.ok(uy > 1 - 1e-6); assert.deepEqual(p, spot(points, k)); continue; }
    if (r > 180) assert.ok(Math.hypot(p[0] - x, p[2] - z) < 4, 'soft at the edge'); moved++;
    assert.ok(ux * dx + uz * dz >= 0 && Math.abs(ux * dz - uz * dx) < 1e-3 * r, 'straight away'); assert.ok(Math.acos(Math.min(1, uy)) < 60 * 1.15 * Math.PI / 180 + 1e-6);
    assert.ok(Math.abs(p[1]) < 1e-5, 'on the ground'); const far = Math.hypot(p[0] - 5, p[2] - 5); assert.ok(far >= r - 1e-3 && far - r <= 80.01);
  }
  assert.ok(moved > 60); const k = 10 * 21 + 12; assert.ok(up(lean.it, k)[0] > 0.5 && spot(push.it, k)[0] > spot(points, k)[0] + 35, 'near it, it is strong');
});
test('below 0 it attracts, and no copy flies past the place', () => {
  for (const s of [-1, -3]) { const m = move('Push Away', { Places: [flat(5, 5)], Strength: s, Amount: 150 }); m.run(1500); for (let k = 0; k < points.count; k++) { const [x, , z] = spot(points, k), p = spot(m.it, k), dot = (p[0] - 5) * (x - 5) + (p[2] - 5) * (z - 5); assert.ok(dot >= 0 && Math.hypot(p[0] - 5, p[2] - 5) <= Math.hypot(x - 5, z - 5) + 1e-3); } }
  const back = move('Push Away', { Places: [flat(5, 5)], Amount: -80 }); back.run(1000); const same = move('Push Away', { Places: [flat(5, 5)], Strength: -1 }); same.run(1000); assert.ok(most(back.it.m, same.it.m) < 1e-3, 'a turned Amount is the same');
});
test('a finger lands and lifts without a jump, and after Return everything stands as it did', () => {
  for (const [Move, step] of [['Lean Away', 0.25], ['Push Away', 16]] as const) {
    const m = move(Move); let last = m.it.m.slice(), top = 0; const go = (n: number, i = {}) => { for (let k = 0; k < n; k++) { const now = m.set(k ? {} : i, 1000 / 60).m; const d = most(now, last); assert.ok(d < step, `${Move} ${k}: ${d}`); top = Math.max(top, d); last = now.slice(); } };
    go(30, { Places: [flat(5, 5)] }); const held = most(last, still); assert.ok(held > step * 2); go(30, { Places: [] }); const half = most(last, still); assert.ok(half > held * 0.3 && half < held * 0.7, `after half of the time: ${half} of ${held}`); assert.ok(m.waits); go(31); assert.ok(most(last, still) < 1e-4); assert.ok(!m.waits, 'nobody asks any more'); assert.ok(top > 0);
  }
  const m = move('Push Away', { Return: 0, Places: [flat(5, 5)] }); m.run(500); m.set({ Places: [] }, 16); assert.ok(most(m.it.m, still) < 1e-4, 'Return 0: at once');
});
test('a pull leaves a trail that closes behind the finger, the same at 30, 60 and 144 images', () => {
  const pull = (hz: number) => { const m = move('Lean Away', { Places: [flat(-400, 0)], Reach: 120, Return: 1 }); for (let k = 1; k <= hz / 2; k++) m.set({ Places: [flat(-400 + 600 * k / (hz / 2), 0)] }, 1000 / hz); return m.it.m.slice(); };
  const a = pull(60), tilt = (m: Float32Array, x: number, z: number) => { const k = (z / 40 + 10) * 21 + x / 40 + 10; return Math.acos(Math.min(1, m[k * 16 + 5]!)); }; assert.ok(tilt(a, 160, 40) > 0.5); assert.ok(tilt(a, 0, 40) > 0.12, 'behind it, it still leans'); assert.ok(tilt(a, 0, 40) < tilt(a, 160, 40)); assert.ok(tilt(a, -360, 40) < tilt(a, 0, 40)); assert.equal(tilt(a, 0, 200), 0, 'beside the way nothing happens');
  // The step of the images is all that may differ.
  for (const hz of [30, 144]) assert.ok(most(pull(hz), a) < 0.06, `${hz}: ${most(pull(hz), a)}`);
});
test('another order of the list, or one finger less, changes nothing for the others', () => {
  const m = move('Push Away', { Places: [flat(-200, 0), flat(200, 0), flat(0, 300)] }); m.run(600); let last = m.it.m.slice(); const near = (x: number, z: number, a: Float32Array, b: Float32Array) => { let d = 0; for (let k = 0; k < points.count; k++) { const p = spot(points, k); if (Math.hypot(p[0] - x, p[2] - z) < 150 && p[0] > 0) d = Math.max(d, most(a.subarray(k * 16, k * 16 + 16), b.subarray(k * 16, k * 16 + 16))); } return d; };
  m.set({ Places: [flat(0, 300), flat(200, 0), flat(-200, 0)] }, 16); assert.ok(most(m.it.m, last) < 1e-3); m.run(100); last = m.it.m.slice(); m.set({ Places: [flat(200, 0)] }, 16); assert.ok(most(m.it.m, last) < 3, 'the others only begin to leave'); m.run(2000); assert.ok(near(200, 0, m.it.m, last) < 1e-3, 'who stays has not moved');
  // While both move, each keeps its own trail.
  const t = new Trails(), at2 = (a: number, b: number, turn: boolean): Place[] => { const l = [{ x: a, y: 0, z: 0, strength: 1 }, { x: b, y: 0, z: 100, strength: -1 }]; return turn ? l.reverse() : l; }; for (let k = 0; k < 40; k++) { const s = t.next(at2(k * 8, 300 - k * 8, k % 2 > 0), 1 / 60, 1, 200); assert.equal(s.count, 2); for (let i = 0; i < 2; i++) assert.equal(Math.sign(s.at[i * 20 + 3]!), s.at[i * 20 + 2] === 0 ? 1 : -1, `image ${k}`); }
});
test('places with a number go by it: far away in one image it is lifted and put down, not pulled across', () => {
  const t = new Trails(), p = (x: number, id: string): Place => ({ x, y: 0, z: 0, strength: 1, id }); t.next([p(0, 'a'), p(50, 'b')], 1, 1, 100); let s = t.next([p(50, 'a'), p(0, 'b')], 1 / 60, 1, 100); assert.equal(s.count, 2); assert.equal(s.at[0], 50, 'they have changed places'); assert.ok(s.at[4]! < 10, 'and the trail comes after');
  s = t.next([p(900, 'a'), p(0, 'b')], 1 / 60, 1, 100); assert.equal(s.count, 3, 'the old one fades where it was'); assert.equal(s.at[11], s.at[11]); assert.ok([0, 1, 2].every(i => s.at[i * 20 + 11]! < 60), 'no trail over the whole table'); for (let k = 0; k < 61; k++) s = t.next([p(900, 'a'), p(0, 'b')], 1 / 60, 1, 100); assert.equal(s.count, 2);
});
test('a strength for each: a list, a switch that is off, and a change without a jump', () => {
  const m = move('Push Away', { Places: [flat(-200, 0), flat(200, 0)], Strength: [1, 0] }); m.run(500); let l = 0, r = 0; for (let k = 0; k < points.count; k++) { const d = Math.hypot(spot(m.it, k)[0] - spot(points, k)[0], spot(m.it, k)[2] - spot(points, k)[2]); if (spot(points, k)[0] < 0) l = Math.max(l, d); else r = Math.max(r, d); } assert.ok(l > 40 && r < 1e-3);
  const p = move('Push Away', { Places: [flat(5, 5)], Strength: true as never }); p.run(500); let last = p.it.m.slice(); p.set({ Strength: false }, 16); assert.ok(most(p.it.m, last) < 2, 'a puck that is lifted'); p.run(1100); assert.ok(most(p.it.m, still) < 1e-4); p.run(500, { Strength: 1 }); last = p.it.m.slice(); p.set({ Strength: -1 }, 16); assert.ok(most(p.it.m, last) < 40); p.run(2000); assert.ok(!p.waits);
});
test('many fingers: 14 at once are no problem, more than there is room for are said, and a movement before it stays', () => {
  const many = (n: number) => Array.from({ length: n }, (_, k) => flat(k % 6 * 130 - 325, Math.floor(k / 6) * 130 - 200)); const m = move('Lean Away', { Places: many(14) }); m.run(500); assert.deepEqual(m.said, []); m.set({ Places: many(MOST_SPOTS + 3) }, 16); assert.match(m.said[0]!, /Only 16 places/);
  const a = move('Lean Away', { Places: many(16) }), b = node<Points>('move-points', { Points: a.it, Move: 'Push Away', Places: many(16) }), c = node<Points>('move-points', { Points: b.it, Move: 'Push Away', Places: many(2) }); assert.deepEqual(b.said, []); assert.match(c.said[0]!, /Only 32 places/);
  // They push together, but never farther than Amount.
  const two = move('Push Away', { Places: [flat(-20, 0), flat(20, 0), flat(0, 20)] }); two.run(500); for (let k = 0; k < points.count; k++) assert.ok(Math.hypot(spot(two.it, k)[0] - spot(points, k)[0], spot(two.it, k)[2] - spot(points, k)[2]) < 80.01);
});
test('two of these nodes know nothing of each other', () => {
  const a = move('Lean Away', { Places: [flat(0, 0)] }), b = move('Lean Away'); a.run(400); b.run(400); assert.ok(most(a.it.m, still) > 0.3); assert.ok(most(b.it.m, still) < 1e-5); a.set({ Enabled: false }); assert.equal(a.it, points); a.set({ Enabled: true }, 16); assert.ok(most(a.it.m, still) < 0.2, 'switched on again it begins anew');
});
test('on a hill: a flat place does not ask for the height, a place in the scene does, and all is along the surface', () => {
  const hill = node<Points>('scatter', { Entities: [node<Entity>('sphere', { Radius: 300 }).it], Count: 1500 }).it, tops = Array.from({ length: hill.count }, (_, k) => k), by = (m: Points, k: number) => Math.hypot(...[0, 1, 2].map(c => spot(m, k)[c]! - spot(hill, k)[c]!)), go = (Places: unknown[]) => { const m = node<Points>('move-points', { Points: hill, Move: 'Push Away', Amount: 60, Reach: 120, Places }); m.run(500); return m.it; };
  const f = go([flat(60, 0)]), s = go([at(60, 294, 0)]); assert.ok(tops.some(k => by(f, k) > 20 && spot(hill, k)[1] > 200) && tops.some(k => by(f, k) > 20 && spot(hill, k)[1] < -200)); assert.ok(tops.some(k => by(s, k) > 20)); assert.ok(tops.every(k => spot(hill, k)[1] > 0 || by(s, k) === 0), 'the far side stays');
  for (const k of tops) { const n = up(hill, k), d = [0, 1, 2].map(c => spot(s, k)[c]! - spot(hill, k)[c]!); assert.ok(Math.abs(d[0]! * n[0] + d[1]! * n[1] + d[2]! * n[2]) < 1e-2); }
});
test('the shell around a crowd holds every copy that is pushed', () => {
  const m = new Float32Array(400 * 16); points.m.subarray(0, 400 * 16).forEach((v, k) => { m[k] = v; }); const seats = seatsOf(m, Uint32Array.from({ length: 400 }, (_, k) => k), null, 1, null, 400), t = new Trails(); let spots = t.next([{ x: -390, y: 0, z: -390, strength: -2 }, { x: 0, y: 0, z: 0, strength: 1.5 }], 1, 1, 300); spots = t.next([{ x: -300, y: 0, z: -390, strength: -2 }, { x: 0, y: 0, z: 0, strength: 1.5 }], 0.1, 1, 300);
  for (const kind of [LEAN, PUSH]) { const crowd: Crowd = { seats, over: null, own: null, size: 1, turn: 0, offset: 0, most: 1, far: 0, vary: 0, spin: 0, upright: false, lift: 0, moves: [awayOf(kind, 70, 300, spots, 2)] }, b = boxOf(crowd, 1, new THREE.Box3()), all = matricesOf({ crowd, outer: null, inner: { m: new Float32Array(at(0).m), count: 1 }, look: null, order: null }); for (let k = 0; k < 400; k++) assert.ok(b.containsPoint(new THREE.Vector3().fromArray(all, k * 16 + 12))); }
  const e = node<Entity>('copy-to-points', { Entities: [node<Entity>('box', {}).it], Points: move('Lean Away', { Places: [flat(0, 0)] }).it }).it as Copies; assert.equal(e.sets[0]!.crowd!.moves.length, 1);
});
