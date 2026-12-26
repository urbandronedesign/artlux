// Fingers played image by image: what each does (Touches), and what several do together (TouchGesture, TouchOrbit).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HAND, LIBRARY } from '@artlux/ix-contracts';
import type { NodeCtx, Point, ScreenFinger, Value } from '@artlux/ix-contracts';
import { TOUCHES_CODE } from '../src/touches.ts';

type Out = Record<string, any>;
const near = (a: number, b: number, e: number, what = '') => assert.ok(Math.abs(a - b) <= e, `${what} ${a} is not ${b} ±${e}`);
/** One node, and the glass in front of it. */
function glass(use: string, set: Record<string, Value> = {}, given: Record<string, Value> = {}, hz = 60) {
  const pins = LIBRARY[`artlux/${use}@1`]!, def = TOUCHES_CODE[`artlux/${use}@1`]!, all = { ...Object.fromEntries((pins.set ?? []).map(p => [p.name, p.value!])), ...set }, inputs: Record<string, Value> = { ...Object.fromEntries(pins.in.filter(p => p.kind !== 'event').map(p => [p.name, p.value!])), ...given };
  let m: any = null, t = 1000; const fired: { pin: string; data?: any; t: number }[] = [], seen: Out[] = [], down = new Map<number, Point>(), screens = new Map<number, ScreenFinger>();
  const k = {
    fired, seen, inputs, down, screens, taken: [] as number[], get t() { return t; }, get out(): Out { return seen.at(-1)!; },
    image(o: { ups?: number[]; events?: string[]; resumed?: boolean } = {}) {
      const dt = 1000 / hz; t += dt;
      const ctx = { t, dt, since: 0, run: 0, node: 'n', set: all, events: (o.events ?? []).map(pin => ({ pin, t })), wired: () => true, given: () => undefined, page: undefined, pageNamed: () => undefined, channel: () => null, limits: () => ({}), pucks: [], touches: [...down].map(([id, p]) => ({ id, ...p })), screens: [...screens.values()], taken: k.taken, table: { width: 1660, height: 934 }, ups: o.ups ?? [], placed: [], resumed: o.resumed === true, random: () => 0 } as unknown as NodeCtx;
      const r = def.update(ctx, inputs, m); m = JSON.parse(JSON.stringify(r.memory)); for (const f of r.fire ?? []) fired.push({ pin: f.pin, ...(f.data !== undefined && { data: f.data }), t }); seen.push(r.out as Out); return r.out as Out;
    },
    wait(ms: number) { for (let a = 0; a < ms - 1e-6; a += 1000 / hz) k.image(); return k.out; },
    up(...ids: number[]) { for (const id of ids) { down.delete(id); screens.delete(id); } return k.image({ ups: ids }); },
    /** All fingers go by this much, in so long. */
    pull(by: Point | ((id: number, u: number, from: Point) => Point), ms: number) { const from = new Map(down), n = Math.max(1, Math.round(ms / 1000 * hz)); for (let i = 1; i <= n; i++) { for (const [id, p] of from) if (down.has(id)) down.set(id, typeof by === 'function' ? by(id, i / n, p) : { x: p.x + by.x * i / n, y: p.y + by.y * i / n }); k.image(); } return k.out; },
    pins: () => fired.map(f => f.pin),
    /** The largest step of an output between two images, from there on. */
    step(pin: string, from = 1) { let most = 0; for (let i = from; i < seen.length; i++) most = Math.max(most, Math.abs(seen[i]![pin] - seen[i - 1]![pin])); return most; },
  };
  k.image(); return k;
}
const HZS = [30, 60, 120];

// ── Touches ──
test('Touches: each finger with all it does, in one order; the one that leaves is said once', () => {
  const k = glass('touches'); k.down.set(7, { x: 100, y: 100 }); let o = k.image();
  assert.deepEqual([o.Count, o.Id, o.State, o.Start], [1, [7], ['Down'], [{ x: 100, y: 100 }]]); assert.deepEqual(k.fired.map(f => [f.pin, f.data]), [['Down', { x: 100, y: 100 }]]);
  o = k.wait(200); assert.deepEqual([o.State, o.Speed], [['Still'], [0]]); near(o.Duration[0], 0.2, 0.02);
  k.down.set(3, { x: 500, y: 100 }); k.pull((id, u, p) => id === 7 ? { x: p.x + 90 * u, y: p.y } : p, 300); o = k.out;
  assert.deepEqual([o.Id, o.State, o.Count], [[7, 3], ['Moving', 'Still'], 2]); near(o.Speed[0], 300, 15); near(o.Move[0].x, 5, 0.1); assert.deepEqual(o.Move[1], { x: 0, y: 0 });
  o = k.up(7); assert.deepEqual([o.Id, o.State, o.Count, o.Points.length], [[3, 7], ['Still', 'Up'], 1, 1]);
  k.down.delete(3); o = k.image(); assert.deepEqual([o.Id, o.State], [[3], ['Cancelled']]); o = k.image(); assert.deepEqual(o.Id, []);
});
test('Touches: one of tap, double tap, hold and swipe, at any frame rate', () => {
  for (const hz of HZS) {
    const tap = glass('touches', {}, {}, hz), at = { x: 300, y: 300 };
    tap.down.set(1, at); tap.wait(100); tap.up(1); assert.deepEqual(tap.pins(), ['Down', 'Up', 'Tapped']);
    tap.wait(100); tap.down.set(2, { x: 305, y: 300 }); tap.wait(80); tap.up(2); assert.deepEqual(tap.pins().slice(3), ['Down', 'Up', 'Tapped', 'Double Tapped']);
    tap.wait(100); tap.down.set(3, at); tap.wait(80); tap.up(3); assert.deepEqual(tap.pins().slice(7), ['Down', 'Up', 'Tapped'], 'three taps are not two double taps');
    const slow = glass('touches', {}, {}, hz); slow.down.set(1, at); slow.wait(60); slow.up(1); slow.wait(400); slow.down.set(2, at); slow.wait(60); slow.up(2); assert.equal(slow.pins().includes('Double Tapped'), false);
    const held = glass('touches', {}, {}, hz); held.down.set(1, at); held.wait(2000); held.pull({ x: 100, y: 0 }, 100); held.up(1); assert.deepEqual(held.pins(), ['Down', 'Held', 'Up']); near(held.fired[1]!.t - held.fired[0]!.t, 600, 1000 / hz + 1);
    const swipes = [[80, 5, 'Right'], [-80, 5, 'Left'], [4, -80, 'Up'], [4, 80, 'Down']] as const;
    for (const [x, y, word] of swipes) { const k = glass('touches', {}, {}, hz); k.down.set(1, at); k.image(); k.pull({ x, y }, 150); k.up(1); assert.deepEqual(k.pins(), ['Down', 'Up', 'Swiped']); assert.equal(k.fired[2]!.data, word); assert.equal(k.out.Direction, word); }
    const stops = glass('touches', {}, {}, hz); stops.down.set(1, at); stops.image(); stops.pull({ x: 80, y: 0 }, 150); stops.wait(200); stops.up(1); assert.deepEqual(stops.pins(), ['Down', 'Up'], 'who stops before lifting has not swiped');
    // A finger that went away and came back is no Held.
    const back = glass('touches', {}, {}, hz); back.down.set(1, at); back.image(); back.pull({ x: 40, y: 0 }, 100); back.pull({ x: -40, y: 0 }, 100); back.wait(1500); assert.deepEqual(back.pins(), ['Down']);
  }
});
test('Touches: two fingers in one image fire twice, each with its place; one that was taken back fires nothing', () => {
  const k = glass('touches'); k.down.set(1, { x: 1, y: 1 }); k.down.set(2, { x: 200, y: 2 }); k.image(); k.wait(50); k.up(1, 2);
  assert.deepEqual(k.fired.filter(f => f.pin === 'Tapped').map(f => f.data), [{ x: 1, y: 1 }, { x: 200, y: 2 }]);
  k.down.set(3, { x: 1, y: 1 }); k.wait(50); k.down.delete(3); k.image(); assert.deepEqual(k.pins().slice(-1), ['Down']);
  // Who was there before anybody looked, or after a restart, has done nothing.
  const r = glass('touches'); r.down.set(1, { x: 1, y: 1 }); r.image({ resumed: true }); r.wait(900); r.up(1); assert.deepEqual(r.pins(), []);
});
test('Touches on the screens: by name, all together, and ways that fit the picture', () => {
  const f = (id: number, output: string, x: number): ScreenFinger => ({ id, output, x, y: 0 });
  const one = glass('touches', { Where: 'wall' }), all = glass('touches', { Where: 'All' }), table = glass('touches');
  for (const k of [one, all, table]) { k.down.set(1, { x: 10, y: 10 }); k.screens.set(1001, f(1001, 'wall', -200)); k.screens.set(1002, f(1002, 'side', 50)); k.image(); }
  assert.deepEqual([one.out.Id, all.out.Id, table.out.Id], [[1001], [1, 1001, 1002], [1]]);
  one.wait(50); one.screens.set(1001, f(1001, 'wall', -180)); one.image(); one.up(1001); assert.equal(one.pins().includes('Tapped'), true, '20 units are 8 mm of a hand');
});

// ── Gestures ──
const pair = (k: ReturnType<typeof glass>, d = 100) => { k.down.set(1, { x: 800 - d / 2, y: 450 }); k.down.set(2, { x: 800 + d / 2, y: 450 }); };
const mm = 1000 / 934;
test('TouchGesture: one finger pulls Drag, and it adds up without a jump', () => {
  for (const hz of HZS) {
    const k = glass('touch-gesture', {}, {}, hz); k.down.set(1, { x: 100, y: 100 }); k.wait(100); k.pull({ x: 200, y: 0 }, 400); const a = k.out.Drag.x; near(a, 194 * mm, 8 * mm + 200 * mm / 400 * 1000 / hz); k.up(1); k.wait(200); assert.equal(k.out.Drag.x, a);
    k.down.set(2, { x: 900, y: 700 }); k.wait(100); assert.equal(k.out.Drag.x, a, 'a new finger elsewhere'); k.pull({ x: -100, y: 0 }, 400); assert.ok(k.out.Drag.x < a); assert.deepEqual([k.out.Zoom, k.out.Rotate, k.out.Pan], [1, 0, { x: 0, y: 0 }]);
    k.up(2); k.image({ events: ['Reset'] }); assert.deepEqual(k.out.Drag, { x: 0, y: 0 });
  }
});
test('TouchGesture: twice as far apart is twice as large, around the place between the fingers; limits are soft', () => {
  const k = glass('touch-gesture', { Units: 'Millimetres' }); pair(k); k.wait(120); k.pull((id, u, p) => ({ x: 800 + (id === 1 ? -1 : 1) * (50 + 4 * u), y: p.y }), 100);
  const z0 = k.out.Zoom; k.pull((id, u) => ({ x: 800 + (id === 1 ? -1 : 1) * 54 * 2 ** u, y: 450 }), 500); near(k.out.Zoom / z0, 2, 0.01); assert.equal(k.out.Rotate, 0);
  const m = k.out.Transform.m as number[]; near(m[0]! * 800 + m[8]! * 450 + m[12]!, 800, 0.01, 'what is between the fingers stays there'); near(m[2]! * 800 + m[10]! * 450 + m[14]!, 450, 0.01);
  for (let i = 0; i < 4; i++) k.pull((id, u) => ({ x: 800 + (id === 1 ? -1 : 1) * (100 + 400 * u), y: 450 }), 200); assert.ok(k.out.Zoom <= 4 && k.out.Zoom > 3.3, `${k.out.Zoom}`);
  const top = k.out.Zoom; k.pull((id, u) => ({ x: 800 + (id === 1 ? -1 : 1) * (500 - 150 * u), y: 450 }), 200); assert.ok(k.out.Zoom < top * 0.95, 'the first way back is felt');
});
test('TouchGesture: two fingers that turn', () => {
  const k = glass('touch-gesture', { Units: 'Millimetres' }); pair(k); k.wait(120); const q = (a: number) => (id: number): Point => ({ x: 800 + (id === 1 ? -50 : 50) * Math.cos(a), y: 450 + (id === 1 ? -50 : 50) * Math.sin(a) });
  k.pull((id, u) => q(u * 0.3)(id), 200); const r = k.out.Rotate; k.pull((id, u) => q(0.3 + u * Math.PI / 2)(id), 600); near(k.out.Rotate - r, 90, 0.5); near(k.out.Zoom, 1, 0.001);
  const m = k.out.Transform.m as number[], a = k.out.Rotate * Math.PI / 180; near(m[0]!, Math.cos(a), 1e-6); near(m[2]!, Math.sin(a), 1e-6); near(k.out['Transform 3D'].m[1], -Math.sin(a), 1e-6);
});

// ── The camera ──
const orbit = (hz = 60, set = {}, given = {}) => glass('touch-orbit', set, given, hz);
test('TouchOrbit: at rest it is the first view, and follows it', () => {
  const k = orbit(60, {}, { Yaw: 0.1, Pitch: 0.08, Distance: 900 }); near(k.out.Yaw, 0.1, 1e-9); near(k.out.Pitch, 0.08, 1e-6); near(k.out.Distance, 900, 1e-6);
  k.inputs.Distance = 1000; k.image(); near(k.out.Distance, 1000, 1e-6);
});
test('one finger goes around, in the direction of the hand; it runs on a little and rests; a tap turns nothing', () => {
  for (const hz of HZS) {
    const k = orbit(hz); k.down.set(1, { x: 800, y: 500 }); k.wait(100); k.pull({ x: 4, y: 3 }, 50); k.up(1); k.wait(300); assert.deepEqual([k.out.Yaw, k.out.Distance], [0, 1200], 'a tap');
    k.down.set(2, { x: 800, y: 500 }); k.wait(100); k.pull({ x: 200, y: 60 }, 500); const y = k.out.Yaw, p = k.out.Pitch; assert.ok(y > 0.05 && p > 0.07, `${y} ${p}`); assert.equal(k.out.Distance, 1200);
    k.up(2); k.wait(60); assert.ok(k.out.Yaw > y, 'it runs on'); k.wait(1500); const end = k.out.Yaw; near(end, 200 * mm / 2000, 0.012); k.wait(100); assert.equal(k.out.Yaw, end, 'and rests');
    assert.ok(k.step('Yaw') < 0.012 * 60 / hz, `no jump: ${k.step('Yaw')}`);
  }
});
test('two fingers zoom and do nothing else: a pull with two, also one that spreads a little, moves nothing', () => {
  const k = orbit(); pair(k, 120); k.wait(100); k.pull((id, u, p) => ({ x: p.x + 250 * u + (id === 2 ? 5 * u : 0), y: p.y + 100 * u }), 500); k.up(1, 2); k.wait(500);
  assert.deepEqual([k.out.Yaw, k.out.Distance, k.out['Target X'], k.out['Target Y']], [0, 1200, 0, 0]);
  // The same way in every image: the logarithm of the distance is that of the fingers.
  const z = orbit(60, {}, { Smooth: 0 }); pair(z, 100); z.wait(120); z.pull((id, u) => ({ x: 800 + (id === 1 ? -1 : 1) * (50 + 5 * u), y: 450 }), 100); const d = z.out.Distance; z.pull((id, u) => ({ x: 800 + (id === 1 ? -1 : 1) * 55 * 2 ** u, y: 450 }), 400);
  near(d / z.out.Distance, 2, 0.01, 'twice as far apart, twice as close'); near(z.out['Target X'], 0, 60); assert.equal(z.out.Yaw, 0);
});
test('a pinch beside the middle keeps the point between the fingers where it is', () => {
  const k = orbit(60, {}, { Smooth: 0, 'Pan Limit': 5000, Yaw: 0.13, Pitch: 0.1 }), at = { x: 1200, y: 250 }; k.down.set(1, { x: at.x - 40, y: at.y }); k.down.set(2, { x: at.x + 40, y: at.y }); k.wait(120);
  /** Where the point of the plane of the target that is under the fingers stands in the scene. */
  const under = () => { const o = k.out, h = 2 * o.Distance * Math.tan(Math.PI / 8) / 1000, y = -o.Yaw * 2 * Math.PI, p = o.Pitch * 2 * Math.PI, u = (at.x - 830) * mm * h, v = -(at.y - 467) * mm * h; return [o['Target X'] + Math.cos(y) * u - Math.sin(y) * Math.sin(p) * v, o['Target Y'] + Math.cos(p) * v, o['Target Z'] - Math.sin(y) * u - Math.cos(y) * Math.sin(p) * v]; };
  const a = under(); k.pull((id, u) => ({ x: at.x + (id === 1 ? -1 : 1) * (40 + 60 * u), y: at.y }), 400); assert.ok(k.out.Distance < 700); under().forEach((v, i) => near(v, a[i]!, 0.5));
});
test('three fingers move the target with the hand, in the plane of the picture, and only after all three have moved', () => {
  const k = orbit(60, {}, { Smooth: 0, Pitch: 0.02, 'Min Pitch': 0 }); for (const [id, x] of [[1, 700], [2, 740], [3, 780]] as const) k.down.set(id, { x, y: 450 }); k.wait(120);
  k.pull((id, u, p) => id === 1 ? { x: p.x + 30 * u, y: p.y } : p, 200); assert.equal(k.out['Target X'], 0, 'one of them alone');
  k.pull({ x: 100, y: 0 }, 300); near(k.out['Target X'], -100 * mm * 2 * 1200 * Math.tan(Math.PI / 8) / 1000, 12); near(k.out['Target Z'], 0, 1e-6); assert.deepEqual([k.out.Yaw, k.out.Distance], [0, 1200]);
  const y = k.out['Target Y']; k.pull({ x: 0, y: 100 }, 300); assert.ok(k.out['Target Y'] > y + 80, 'pulled down, the thing goes down'); 
  for (let i = 0; i < 12; i++) k.pull({ x: -300, y: 0 }, 200); assert.ok(Math.hypot(k.out['Target X'], k.out['Target Y'], k.out['Target Z']) <= 500.001, 'it cannot get lost');
});
test('fingers of one hand land one after another and leave one after another: one gesture, no jump, nothing of another one', () => {
  for (const hz of HZS) for (const n of [2, 3]) for (const gap of [15, 35, 60]) {
    const k = orbit(hz); for (let id = 1; id <= n; id++) { k.down.set(id, { x: 700 + 45 * id, y: 450 }); k.wait(gap); }
    k.pull({ x: 150, y: 0 }, 400); const o = k.out; assert.equal(o.Yaw, 0, `${n} fingers, ${gap} ms, ${hz}`);
    // They lift while the hand still moves.
    for (let id = 1; id <= n; id++) { k.up(id); k.pull({ x: 20, y: 0 }, gap); } k.wait(600);
    assert.equal(k.out.Yaw, 0); assert.equal(k.out.Distance, 1200); if (n === 3) assert.ok(k.out['Target X'] < -50); else assert.equal(k.out['Target X'], 0);
    assert.ok(k.step('Target X') < 60 * 30 / hz, `${k.step('Target X')}`);
  }
});
test('a second finger lands during a pull, a third during a pinch, one leaves a pinch: no jump', () => {
  const k = orbit(120); k.down.set(1, { x: 700, y: 450 }); k.wait(100); k.pull({ x: 100, y: 0 }, 300); k.wait(1500); const y = k.out.Yaw, n = k.seen.length;
  k.down.set(2, { x: 1000, y: 300 }); k.wait(200); assert.equal(k.out.Yaw, y); k.pull((id, u, p) => id === 2 ? { x: p.x + 80 * u, y: p.y } : p, 300); k.wait(1800); assert.equal(k.out.Yaw, y); const d = k.out.Distance; assert.ok(d < 1150);
  k.up(2); k.pull({ x: 60, y: 0 }, 200); k.wait(700); assert.deepEqual([k.out.Yaw, k.out.Distance], [y, d], 'the one that stays goes on with nothing');
  k.down.set(4, { x: 900, y: 420 }); k.down.set(5, { x: 940, y: 470 }); k.wait(300); assert.equal(k.out.Distance, d); k.pull({ x: 60, y: 0 }, 200); k.wait(700); assert.equal(k.out.Distance, d); assert.equal(k.out.Yaw, y);
  assert.ok(k.step('Distance', n) < 25, `${k.step('Distance', n)}`);
});
test('limits: never below the floor, never into the model, never lost, whatever the hands do', () => {
  let seed = 5; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let run = 0; run < 60; run++) {
    const k = orbit(60, {}, { 'Min Pitch': 0.01, 'Max Pitch': 0.2, 'Min Distance': 400, 'Max Distance': 2000, 'Pan Limit': 300 }); let id = 1;
    for (let part = 0; part < 6; part++) { const n = 1 + Math.floor(r() * 4), ids = Array.from({ length: n }, () => id++); for (const i of ids) { k.down.set(i, { x: 500 + r() * 300, y: 300 + r() * 300 }); if (r() < 0.6) k.image(); } k.wait(90); const to = new Map(ids.map(i => [i, { x: r() * 1600, y: r() * 900 }])); k.pull((i, u, p) => ({ x: p.x + (to.get(i)!.x - p.x) * u, y: p.y + (to.get(i)!.y - p.y) * u }), 100 + r() * 400); for (const i of ids) k.up(i); }
    for (const o of k.seen) { assert.ok(o.Pitch >= 0.01 - 1e-9 && o.Pitch <= 0.2 + 1e-9, `${o.Pitch}`); assert.ok(o.Distance >= 400 - 1e-6 && o.Distance <= 2000 + 1e-6, `${o.Distance}`); assert.ok(Math.hypot(o['Target X'], o['Target Y'], o['Target Z']) <= 300.01); }
  }
});
test('people opposite each other are no pinch; the second waits until the first is over', () => {
  const k = orbit(); k.down.set(1, { x: 800, y: 60 }); k.wait(100); k.down.set(2, { x: 850, y: 900 }); k.pull((id, u, p) => ({ x: p.x + (id === 1 ? 100 : -300) * u, y: p.y }), 400); k.wait(500);
  const y = k.out.Yaw; assert.ok(y > 0.03, 'the first turns it'); assert.equal(k.out.Distance, 1200); k.up(1); k.wait(150); assert.ok(Math.abs(k.out.Yaw - y) < 0.002); k.pull({ x: -200, y: 0 }, 300); k.wait(500); assert.ok(k.out.Yaw < y - 0.05, 'now the other one does');
});
test('a finger on a button, and the feet of a puck, turn nothing', () => {
  const k = orbit(); k.down.set(1, { x: 800, y: 450 }); k.image(); k.taken = [1]; k.pull({ x: 200, y: 0 }, 300); assert.equal(k.out.Yaw, 0);
  k.down.set(2, { x: 860, y: 600 }); k.wait(100); k.pull((id, u, p) => id === 2 ? { x: p.x + 100 * u, y: p.y } : p, 300); assert.ok(k.out.Yaw > 0.02, 'one finger beside it is one finger');
  // Three points that were told as fingers and are taken back as feet: nothing goes on from them.
  const f = orbit(); for (const id of [1, 2, 3]) f.down.set(id, { x: 700 + 20 * id, y: 450 }); f.wait(60); for (const id of [1, 2, 3]) f.down.delete(id); f.wait(500); assert.deepEqual([f.out.Yaw, f.out.Distance, f.out['Target X']], [0, 1200, 0]);
});
test('Reset goes back softly and the short way; a finger that lands takes over; Focus looks from outside', () => {
  const k = orbit(); for (let i = 0; i < 6; i++) { k.down.set(i, { x: 200, y: 450 }); k.wait(100); k.pull({ x: 900, y: 0 }, 300); k.up(i); } k.wait(900); assert.ok(k.out.Yaw > 2); const from = k.seen.length;
  k.image({ events: ['Reset'] }); k.wait(6000); near(k.out.Yaw - Math.round(k.out.Yaw), 0, 1e-6); near(k.out.Pitch, 0.06, 1e-6); near(k.out.Distance, 1200, 1e-6); assert.ok(k.step('Yaw', from) < 0.05, 'softly');
  Object.assign(k.inputs, { 'Focus X': 200, 'Focus Y': 100, 'Focus Z': 0, 'Focus Size': 300 }); const n = k.seen.length; k.image({ events: ['Focus'] }); k.wait(3000); near(k.out['Target X'], 200, 0.1); near(k.out.Yaw - Math.round(k.out.Yaw), -0.25, 1e-3, 'from the right side'); near(k.out.Distance, 724, 3); assert.ok(k.step('Distance', n) < 40);
});
test('the numbers of a hand are what the texts say', () => { assert.deepEqual([HAND.slack, HAND.chooseMs, HAND.tap, HAND.tapMs], [6, 80, 10, 500]); });
