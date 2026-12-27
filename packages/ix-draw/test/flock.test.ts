// A Flock in numbers: it stays in its space, nobody goes through anybody, it comes, flees and calms down; and the same again gives the same.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DRAW, type Value } from '@artlux/ix-contracts';
import type { Ctx } from '../src/api.ts';
import type { Copies } from '../src/three-d/entity.ts';
import { Flock, STEP, TOLD, type World } from '../src/three-d/flock.ts';
import { threeD } from '../src/three-d/index.ts';
import type { Points } from '../src/three-d/points.ts';
import { ROW, swimming } from '../src/three-d/swim.ts';

const usual: World = { count: 80, length: 60, speed: 200, space: [0, 0, 0, 1200, 500, 600], together: 0.5, apart: 0.5, same: 0.5, spread: 0.2, seed: 1, come: [], flee: [], reach: 250, rocks: [], others: new Float32Array(0) };
const POLE = { x: 0, y: 0, z: 0, inv: [1 / 60, 0, 0, 0, 1 / 60, 0, 0, 0, 1 / 60], flat: true }, finger = (x: number, z = 0) => ({ x, y: 0, z, strength: 1, flat: true });
/** Plays it, and looks at each image. */
function play(f: Flock, w: World, seconds: number, each?: (o: Float64Array, before: Float64Array | null, dt: number) => void, hz = 60): Float64Array {
  let was: Float64Array | null = null, o = new Float64Array(0);
  for (let k = 0; k < Math.round(seconds * hz); k++) { f.go(w, 1 / hz); o = new Float64Array(f.n * TOLD); f.give(w, o); each?.(o, was, 1 / hz); was = o; }
  return o;
}
const far = (o: Float64Array, x: number, z: number) => { let s = 0; for (let i = 0; i < o.length; i += TOLD) s += Math.hypot(o[i]! - x, o[i + 2]! - z); return s / (o.length / TOLD); };
const worst = (a: Float64Array, b: Float64Array) => { assert.equal(a.length, b.length); let d = 0; for (let k = 0; k < a.length; k++) d = Math.max(d, Math.abs(a[k]! - b[k]!)); return d; };
const pace = (o: Float64Array, was: Float64Array, dt: number) => { let s = 0; for (let i = 0; i < o.length; i += TOLD) s += Math.hypot(o[i]! - was[i]!, o[i + 1]! - was[i + 1]!, o[i + 2]! - was[i + 2]!) / dt; return s / (o.length / TOLD); };

test('it stays in its space and out of a pole, turns no faster than a body can, and swims belly down', () => {
  for (const more of [{}, { speed: 25, length: 80, count: 40 }, { speed: 330, length: 50, same: 0.9, space: [0, 300, 0, 1500, 150, 600] as const }, { flee: [finger(100)] }]) {
    const w = { ...usual, rocks: [POLE], ...more }, [mx, my, mz, sx, sy, sz] = w.space; let turn = 0, pitch = 0, leap = 0;
    play(new Flock(), w, 12, (o, was, dt) => { for (let i = 0; i < o.length; i += TOLD) {
      assert.ok(Math.abs(o[i]! - mx) <= sx / 2 && Math.abs(o[i + 1]! - my) <= sy / 2 && Math.abs(o[i + 2]! - mz) <= sz / 2, 'outside'); assert.ok(Math.hypot(o[i]!, o[i + 2]!) > 60, 'in the pole');
      pitch = Math.max(pitch, Math.abs(o[i + 4]!)); if (was) { turn = Math.max(turn, Math.abs(o[i + 3]! - was[i + 3]!) / dt); leap = Math.max(leap, Math.hypot(o[i]! - was[i]!, o[i + 1]! - was[i + 1]!, o[i + 2]! - was[i + 2]!) / dt); }
    } });
    assert.ok(turn < 16, `${turn} a second`); assert.ok(pitch < 0.55, `it stands on its head: ${pitch}`); assert.ok(leap < 6 * Math.max(w.speed, w.length * 2), `it leaps: ${leap}`);
  }
});
test('each keeps room for itself: two bodies are hardly ever in the same place', () => {
  for (const more of [{}, { speed: 25, length: 80, count: 40 }]) {
    const w = { ...usual, ...more }; let looks = 0, inside = 0;
    play(new Flock(), w, 12, (o, was) => { if (!was || looks++ % 20) return; const n = o.length / TOLD, at = (q: number, u: number) => { const c = Math.cos(o[q + 4]!) * u * w.length * o[q + 9]!; return [o[q]! + Math.cos(o[q + 3]!) * c, o[q + 1]! + Math.sin(o[q + 4]!) * u * w.length, o[q + 2]! - Math.sin(o[q + 3]!) * c] as const; };
      for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { let d = Infinity; for (const u of [-0.3, 0, 0.3]) for (const v of [-0.3, 0, 0.3]) { const a = at(i * TOLD, u), b = at(j * TOLD, v); d = Math.min(d, Math.hypot(a[0] - b[0], (a[1] - b[1]) * 0.55, a[2] - b[2])); } if (d < w.length * 0.08) inside++; } });
    assert.ok(inside / (looks / 20) / w.count < 0.01, `${inside} in ${looks / 20} looks`);
  }
});
test('it comes when it is called, darts away from a finger at once, and calms down by itself', () => {
  const f = new Flock(), w = { ...usual, count: 50 }; play(f, w, 3);
  const called = { ...w, come: [{ x: 400, y: 0, z: 100, strength: 1 }] }, there = play(f, called, 8); assert.ok(far(there, 400, 100) < 270, `${far(there, 400, 100)}`); assert.ok(f.arrived > 0.6);
  const scared = { ...w, flee: [finger(400, 100)] }, gone = play(f, scared, 2.5, () => {}); let near = 0; for (let i = 0; i < gone.length; i += TOLD) if (Math.hypot(gone[i]! - 400, gone[i + 2]! - 100) < 125) near++; assert.ok(near <= 2, `${near} are still there`);
  play(f, w, 10); assert.equal(f.scared, 0); let calm = 0, n = 0; play(f, w, 2, (o, was, dt) => { if (was) { calm += pace(o, was, dt); n++; } }); assert.ok(calm / n < 1.25 * w.speed, `${calm / n}`);
  const weak = new Flock(); play(weak, { ...called, come: [{ ...called.come[0]!, strength: 0 }] }, 3); assert.equal(weak.arrived, 0, 'Come 0 calls nobody');
});
test('a visitor sees the answer within a third of a second, also of fish that hardly swam', () => {
  const f = new Flock(), w = { ...usual, count: 34, length: 95, speed: 38, reach: 430, space: [0, 0, 0, 900, 520, 620] as const }, a = play(f, w, 4), x = 150; let most = 0, top = 0;
  const b = play(f, { ...w, flee: [finger(x)] }, 0.33, (o, was, dt) => { if (was) top = Math.max(top, pace(o, was, dt)); for (let i = 0; i < o.length; i += TOLD) most = Math.max(most, Math.abs(o[i + 6]!)); }); assert.ok(f.scared > 0.6, `${f.scared}`);
  let moved = 0, n = 0; for (let i = 0; i < a.length; i += TOLD) if (Math.hypot(a[i]! - x, a[i + 2]!) < 250) { n++; moved += Math.hypot(b[i]! - a[i]!, b[i + 2]! - a[i + 2]!); } assert.ok(moved / n > 0.8 * w.length, `${moved / n}`); assert.ok(most > 0.6, 'its body bends');
  let later = 0; play(f, { ...w, flee: [finger(x)] }, 2); play(f, { ...w, flee: [finger(x)] }, 0.5, (o, was, dt) => { if (was) later = Math.max(later, pace(o, was, dt)); }); assert.ok(later < 0.6 * top, `then it glides: ${later} of ${top}`);
});
test('nobody trembles: a turn to one side is followed through', () => {
  for (const more of [{}, { speed: 25, length: 80, count: 40, rocks: [POLE] }]) { let turns = 0; const w = { ...usual, ...more }, side = new Float64Array(w.count); play(new Flock(), w, 15, (o, was, dt) => { if (was) for (let i = 0; i < w.count; i++) { const r = (o[i * TOLD + 3]! - was[i * TOLD + 3]!) / dt; if (Math.abs(r) > 0.15) { if (r * side[i]! < 0) turns++; side[i] = r; } } }); assert.ok(turns / w.count / 15 < 0.6, `${turns / w.count / 15} times a second`); }
});
test('hovering they look in many directions, and not all are level', () => {
  const o = play(new Flock(), { ...usual, count: 40, length: 80, speed: 25, same: 0.35, rocks: [POLE] }, 20); let x = 0, z = 0, tilt = 0; for (let i = 0; i < o.length; i += TOLD) { x += Math.cos(o[i + 3]!); z += Math.sin(o[i + 3]!); tilt += Math.abs(o[i + 4]!); } assert.ok(Math.hypot(x, z) / 40 < 0.8, `${Math.hypot(x, z) / 40}`); assert.ok(tilt / 40 > 0.06, `${tilt / 40}`);
});
test('the tail beats faster when it hurries, each in its own time, and the body bends into the turn', () => {
  const beat = (speed: number) => { const f = new Flock(), w = { ...usual, speed, count: 20 }, a = play(f, w, 1), b = play(f, w, 4); let s = 0; for (let i = 0; i < a.length; i += TOLD) s += b[i + 5]! - a[i + 5]!; return s / 20 / 4; };
  assert.ok(beat(240) > 1.8 * beat(30)); let same = 0, n = 0; const phases = new Set<number>();
  const o = play(new Flock(), usual, 10, (o, was, dt) => { if (was) for (let i = 0; i < o.length; i += TOLD) { const r = (o[i + 3]! - was[i + 3]!) / dt; if (Math.abs(r) > 0.8) { n++; if (r * o[i + 6]! < 0) same++; } } }); assert.ok(n > 100 && same / n > 0.9, `${same} of ${n}`);
  for (let i = 0; i < o.length; i += TOLD) phases.add(Math.floor((o[i + 5]! % 1) * 10)); assert.ok(phases.size >= 8, 'all in step');
});
test('the same seed gives the same, at 30, 60 and 144 images; after a pause it goes on where it was', () => {
  const w = { ...usual, rocks: [POLE], flee: [finger(200)] }, a = play(new Flock(), w, 6), again = new Flock(); assert.equal(worst(play(again, w, 6), a), 0);
  for (const hz of [30, 144]) assert.ok(worst(play(new Flock(), w, 6, undefined, hz), a) < 0.05, `${hz}: ${worst(play(new Flock(), w, 6, undefined, hz), a)}`);
  const other = play(new Flock(), { ...w, seed: 2 }, 6); assert.ok(worst(other, a) > 50);
  const b = new Float64Array(a.length); again.go(w, 600); again.give(w, b); assert.ok(worst(b, a) < 0.25 * w.speed * 6, 'ten minutes hidden, and no jump'); again.again(); assert.equal(worst(play(again, w, 6), a), 0, 'Reset');
});
test('more of them make nobody jump, and who is not wanted any more fades away', () => {
  const f = new Flock(), w = { ...usual, count: 20 }, a = play(f, w, 1); f.go({ ...w, count: 30 }, STEP); assert.equal(f.n, 30); const o = new Float64Array(30 * TOLD); f.give(w, o); assert.ok(o[20 * TOLD + 8]! < 0.1, 'it grows'); assert.ok(Math.abs(o[0]! - a[0]!) < 20);
  f.go({ ...w, count: 5 }, STEP); assert.equal(f.n, 20, 'not at once'); play(f, { ...w, count: 5 }, 1.5); assert.equal(f.n, 5); play(f, { ...w, count: 0 }, 1.5); assert.equal(f.n, 0);
  for (const odd of [{ length: 0.1 }, { space: [0, 0, 0, 0, 0, 0] as const }, { space: [0, 0, 0, 10, 10, 10] as const }, { speed: 0 }, { come: [finger(0)], flee: [finger(0)], rocks: [POLE, { ...POLE, flat: false }] }]) for (const v of play(new Flock(), { ...usual, count: 30, ...odd }, 2)) assert.ok(Number.isFinite(v));
});
test('it makes room for the others that it knows of', () => {
  const others = new Float32Array([0, 0, 0, 1, 0, 0, 300]); let hit = 0, n = 0; const w = { ...usual, count: 30, others }; play(new Flock(), w, 10, o => { for (let i = 0; i < o.length; i += TOLD) { n++; if (Math.abs(o[i]!) < 100 && Math.hypot(o[i + 1]! * 0.55, o[i + 2]!) < 12) hit++; } }); assert.ok(hit / n < 0.002, `${hit} of ${n}`);
});

// ── The node ──
const part = threeD(), at = (x: number, y = 0, z = 0, s = 1) => ({ kind: 'transform' as const, m: [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, x, y, z, 1] });
function node<T>(use: string, more: Record<string, unknown> = {}) {
  const m = part.makers.find(m => m.use === `artlux/${use}@1`)!, out: Record<string, Value> = {}, said: string[] = [], now = { t: 0, dt: 16, seed: 1 }; let waits = false;
  const ctx = { now, run: 0, node: use, problem: (t: string) => said.push(t), wait() { waits = true; }, goOn() {}, copies() {}, own: (x: unknown) => x, all: (v: unknown) => (Array.isArray(v) ? v : v == null ? [] : [v]).filter(x => x != null), get: (v: unknown) => v ?? null, picture: () => null, file: () => null, out: (k: string, v: Value) => { out[k] = v; }, emit() {} } as unknown as Ctx;
  const input = { ...Object.fromEntries(DRAW[m.use]!.in.map(p => [p.name, p.value])), ...more } as Record<string, Value>, state = m.make(ctx, input), set = (i: Record<string, unknown> = {}, ms = 1000 / 60) => { now.t += ms; Object.assign(input, i); /* As the drawer: what is not ready is asked again. */ do { waits = false; m.update(ctx, state, { ...input }); if (waits) now.t += 1e-6; } while (waits); return m.gives(state) as T; };
  return { it: set(), set, out, said, moves: m.moves };
}
test('its points go into CopyToPoints as those of a Scatter do, with their sizes, and tell each copy how it swims', () => {
  const f = node<Points>('flock', { Count: 12, 'Size Spread': 0.5 }); assert.equal(f.moves, true, 'once for each image, however many views show it'); const p = f.it; assert.equal(p.count, 12); assert.equal(new Set(p.ids).size, 12); assert.equal(p.swim!.length, 48);
  for (let k = 0; k < 12; k++) { const i = k * 16, m = p.m, l = (c: number) => Math.hypot(m[i + c]!, m[i + c + 1]!, m[i + c + 2]!); assert.ok(l(0) > 0.45 && l(0) < 1.55 && Math.abs(l(0) - l(4)) < 1e-5 && Math.abs(l(0) - l(8)) < 1e-5); assert.ok(m[i + 5]! > 0.8 * l(0), 'its back is up'); assert.equal(m[i + 9], 0, 'it does not lie on its side'); assert.ok(p.swim![k * 4]! >= 0 && p.swim![k * 4]! < 1); }
  const box = node<never>('box').it, c = node<Copies>('copy-to-points', { Points: p, Entities: [box], 'On Foot': false, Size: 2 }).it, s = c.sets[0]!; assert.equal(s.swim!.length, 12 * ROW);
  // What the shader makes of it: the head is half a length before the middle, as long as Flock says: CopyToPoints may make the model as large as that.
  for (let k = 0; k < 12; k++) { const r = s.swim!.subarray(k * ROW, k * ROW + ROW), long = 1 / Math.hypot(r[4]!, r[5]!, r[6]!), size = Math.hypot(p.m[k * 16]!, p.m[k * 16 + 1]!, p.m[k * 16 + 2]!); assert.ok(Math.abs(long - 60 * size) < 1e-2, `${long}`); assert.ok(Math.abs(Math.hypot(r[8]!, r[9]!, r[10]!) - 1) < 1e-5); }
  const m = p.m.slice(), next = f.set(); assert.notEqual(next, p); assert.deepEqual(p.m, m, 'what was given stays as it is');
  assert.equal(node<Points>('flock', { Body: 'Stiff' }).it.swim, null); assert.ok([...node<Points>('flock', { Body: 'Eel' }).it.swim!].filter((_, k) => k % 4 === 0).every(v => v >= 1 && v < 2));
});
test('Places, Transforms, points and other flocks come in, and it says how it feels', () => {
  const f = node<Points>('flock', { Count: 40, 'Flee From': [{ x: 0, y: 0 }], Reach: 900 }); for (let k = 0; k < 30; k++) f.set(); assert.ok((f.out.Scared as number) > 0.8);
  const g = node<Points>('flock', { Count: 40, 'Come To': [at(300)], Obstacles: [{ x: 0, y: 0 }, at(0, 100, 0, 2), null, 'a'], Radius: [50, 30], Others: [f.it] }); for (let k = 0; k < 480; k++) { const p = g.set(); for (let i = 0; i < p.count; i++) assert.ok(Math.hypot(p.m[i * 16 + 12]!, p.m[i * 16 + 14]!) > 50); } assert.ok((g.out.Arrived as number) > 0.5); assert.deepEqual(g.said, []);
  const first = node<Points>('flock', { Count: 9 }), was = first.it.m.slice(); for (let k = 0; k < 60; k++) first.set(); const back = first.set({ '#begun': 1 }, 0).m; assert.deepEqual(back, was, 'Reset');
});
test('the bend finds its places in the shaders of three.js, and the material of the author stays as it was', () => {
  for (const [m, name] of [[new THREE.MeshStandardMaterial(), 'physical'], [new THREE.MeshDepthMaterial(), 'depth'], [new THREE.MeshDistanceMaterial(), 'distance']] as const) {
    const before = Object.keys(m).join(), t = swimming(m as THREE.Material), s = { vertexShader: (THREE.ShaderLib as unknown as Record<string, { vertexShader: string }>)[name]!.vertexShader }; t.onBeforeCompile(s as never, null as never);
    assert.match(s.vertexShader, /ixBent = ixSwim\(instanceMatrix \* mvPosition\)/, name); if (name !== 'depth') assert.match(s.vertexShader, /worldPosition = ixBent/, name); if (name === 'physical') assert.match(s.vertexShader, /ixTurn\(im \* transformedNormal/);
    assert.equal(Object.keys(m).join(), before); assert.notEqual(t.uuid, m.uuid); assert.notEqual(t.customProgramCacheKey(), m.customProgramCacheKey()); (m as THREE.Material).opacity = 0.3; assert.equal(t.opacity, 0.3); const v = t.version; (m as THREE.Material).needsUpdate = true; assert.ok(t.version > v);
  }
});
test('its first steps can be cut into pieces: it comes to stand at the same places', () => {
  const w = { ...usual, count: 300, seed: 5 }, whole = new Flock(), cut = new Flock(), told = (f: Flock) => { const o = new Float64Array(f.n * TOLD); f.give(w, o); return o; }; whole.go(w, 0);
  let images = 1; for (; !cut.ready({ ...w, speed: images === 1 ? w.speed : 1 }, { left: 3000 }); images++) assert.ok(images < 50); assert.equal(images, 6); cut.go(w, 0); assert.deepEqual(told(cut), told(whole));
  for (const f of [whole, cut]) for (let k = 0; k < 30; k++) f.go(w, 1 / 60); assert.deepEqual(told(cut), told(whole)); assert.equal(cut.ready(w, { left: 0 }), true);
});
test('several flocks that begin in one image share its time, by the clock, also when a step takes long', () => {
  // A clock on which each step takes 2 ms, as in code that runs for the first time.
  const real = performance.now, proto = Flock.prototype as unknown as { step(w: World): void }, step = proto.step; let t = 1e6, steps = 0; performance.now = () => t; proto.step = function (this: Flock, w) { t += 2; steps++; step.call(this, w); };
  try {
    const now = { t: 5000, dt: 16, seed: 1 }, maker = threeD().makers.find(m => m.use === 'artlux/flock@1')!, input = Object.fromEntries(DRAW[maker.use]!.in.map(p => [p.name, p.value])) as Record<string, Value>; let waits = 0;
    const ctx = { now, run: 0, node: 'f', problem() {}, wait() { waits++; }, goOn() {}, copies() {}, own: (x: unknown) => x, all: () => [], get: () => null, out() {}, emit() {}, set: {} } as unknown as Ctx, all = [1, 2, 3].map(Seed => ({ s: maker.make(ctx, input), i: { ...input, Count: 200, Seed } }));
    let images = 0, most = 0; do { waits = 0; const a = steps; for (const f of all) maker.update(ctx, f.s, f.i); most = Math.max(most, steps - a); now.t += 16; t += 10; images++; } while (waits && images < 500);
    assert.ok(images < 500 && images > 60, String(images)); assert.ok(most <= 3, `${most} steps in one image`);
  } finally { performance.now = real; proto.step = step; }
});
