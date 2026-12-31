// Places that make room, that go along a line, that look where they go; and places of the table in units of a picture.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MOST_PUSHES, pictureOf } from '@artlux/ix-contracts';
import type { Point, Project, PuckPose, Value } from '@artlux/ix-contracts';
import { TRAVEL_CODE as T } from '../src/travel.ts';
import { json, n, near, play, project, visit } from './help.ts';

type In = Record<string, Value>;
const vals = (i: In) => Object.fromEntries(Object.entries(i).map(([k, value]) => [k, { value }]));
const frame = (use: string, i: In = {}, set: In = {}) => play(project({ a: n(use, { in: vals(i), set }) }), visit(), [1]);
const now = (use: string, i: In = {}, set: In = {}): Record<string, any> => frame(use, i, set).last.values['0/a']!;
const said = (use: string, i: In = {}) => frame(use, i).problems.map(p => p.text);
/** 1600 x 1000 mm: there a unit of a picture is a millimetre. */
const ROOM: Project['room'] = { format: 1, outputs: { table: { kind: 'table', name: 'Table', widthMm: 1600, heightMm: 1000 } } };
const P = (x: number, y: number): Point => ({ x, y }), V = (l: Point[]) => l as unknown as Value, far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const is = (a: Point, x: number, y: number, eps = 1e-6) => assert.ok(Math.abs(a.x - x) <= eps && Math.abs(a.y - y) <= eps, `${a.x}, ${a.y} is not ${x}, ${y}`);
/** Its outputs at each of many moments. `save`: the memory goes through a file each time. */
const over = (use: string, times: number[], i: (t: number) => In, set: In = {}, save = false) => {
  const node = CODE[use]!; let m: any = node.create?.(), last = times[0]! - (times[1]! - times[0]!);
  return times.map(t => { const r = node.update({ t, dt: t - last, set: { Looks: 'Right', Upright: true, ...set } }, { Smooth: 0.15, ...i(t) }, m); last = t; m = save ? json(r.memory) : r.memory; return r.out; });
};
const CODE: Record<string, any> = { heading: T['artlux/heading@1'], push: T['artlux/push-away@1'], sample: T['artlux/sample-path@1'] };

// ── PushAway ──
const pushed = (Points: Value, Places: Value, more: In = {}) => now('push-away', { Points, Places, ...more });
test('PushAway: nobody there changes nothing; one is one, a list is a list, and the order stays', () => {
  const l = [P(0, 0), P(50, 0), P(500, 0)];
  const none = pushed(V(l), []); assert.deepEqual(none.Points, l); assert.deepEqual([none.Angle, none.Near], [[0, 0, 0], [0, 0, 0]]);
  assert.deepEqual(pushed([], V([P(0, 0)])).Points, []);
  const one = pushed(P(60, 0) as unknown as Value, P(0, 0) as unknown as Value); assert.ok(one.Points.x > 120 && one.Points.y === 0); assert.equal(one.Angle, 0); assert.ok(one.Near > 0.5 && one.Near < 1);
  const o = pushed(V(l), V([P(0, 60)])); assert.equal(o.Points.length, 3); assert.deepEqual(o.Points[2], l[2], 'too far away to feel it'); near(o.Angle[0], 270); assert.equal(o.Near[2], 0);
  assert.deepEqual(pushed(V(l), V([P(0, 0)]), { Strength: 0 }).Points, l);
});
test('PushAway: at Strength 1 the circle is free, whatever Soft is, and those farther out stay farther out', () => {
  for (const Soft of [0, 0.2, 0.5, 1]) {
    const l = Array.from({ length: 400 }, (_, i) => P(i, 0)), o = pushed(V(l), V([P(0, 0)]), { Soft }).Points as Point[];
    for (const [i, p] of o.entries()) { const d = Math.hypot(p.x, p.y); assert.ok(d >= 120 - 1e-6, `${Soft} ${i}: ${d}`); if (i > 1) assert.ok(p.x >= o[i - 1]!.x - 1e-9, `${Soft} ${i}: the order`); }
    is(o[399]!, 399, 0);
  }
  // On the edge of what it feels nothing jumps.
  const at = (x: number) => (pushed(V([P(x, 0)]), V([P(0, 0)])).Points as Point[])[0]!.x; near(at(239.99) - 239.99, 0, 0.01);
});
test('PushAway: exactly on the place each one goes its own way, always the same', () => {
  const l = [P(5, 5), P(5, 5), P(5, 5)], a = pushed(V(l), V([P(5, 5)])), b = pushed(V(l), V([P(5, 5)]));
  assert.deepEqual(a, b); for (const p of a.Points) near(far(p, P(5, 5)), 120, 1e-6); assert.ok(far(a.Points[0], a.Points[1]) > 50); assert.deepEqual(a.Near, [1, 1, 1]);
});
test('PushAway: below 0 they come, and none flies through the place', () => {
  for (let x = 1; x < 240; x += 7) { const p = (pushed(V([P(x, 0)]), V([P(0, 0)]), { Strength: -1 }).Points as Point[])[0]!; assert.ok(p.x >= -1e-9 && p.x <= x, `${x} -> ${p.x}`); }
  near((pushed(V([P(60, 0)]), V([P(0, 0)]), { Strength: -1 }).Angle as number[])[0], 180);
});
test('PushAway: a place that comes and goes softly makes no jump, also beside another one', () => {
  const l = Array.from({ length: 120 }, (_, i) => P((i % 12) * 40 - 220, Math.floor(i / 12) * 40 - 180));
  let was: Point[] | null = null, most = 0;
  for (let s = 0; s <= 1.0001; s += 0.01) { const o = pushed(V(l), V([P(-61, 13), P(87, -9)]), { Strength: [1, Math.min(1, s)] }).Points as Point[]; if (was) o.forEach((p, i) => { most = Math.max(most, far(p, was![i]!)); }); was = o; }
  assert.ok(most < 25, `the largest step is ${most}`);
  assert.deepEqual(pushed(V(l), V([P(-61, 13), P(87, -9)]), { Strength: [1, 0] }).Points, pushed(V(l), V([P(-61, 13)])).Points, 'one of strength 0 is not there');
});
test('PushAway: many places at once leave each circle free where there is room, each with its own Radius', () => {
  const places = [P(-200, 0), P(0, 0), P(200, 0)], Radius = [60, 120, 40], l = Array.from({ length: 600 }, (_, i) => P((i % 30) * 20 - 300, Math.floor(i / 30) * 20 - 200));
  const o = pushed(V(l), V(places), { Radius }).Points as Point[]; for (const p of o) places.forEach((c, k) => assert.ok(far(p, c) >= Radius[k]! - 0.5, `${far(p, c)} < ${Radius[k]}`));
});
test('PushAway: Here of two pucks is its Strength, each of its own place', () => {
  const p = project({ a: n('puck', { set: { Which: '1', Units: 'Picture' } }), b: n('puck', { set: { Which: '2', Units: 'Picture' }, at: [0, 200] }), g: n('push-away', { in: vals({ Points: V([P(0, 0), P(300, 0)]) }) }) }, 'a.At > g.Places; b.At > g.Places; a.Here > g.Strength; b.Here > g.Strength', { room: ROOM });
  const at = (puck: 1 | 2, x: number): PuckPose => ({ puck, at: { x, y: 510 }, angle: 0, turned: 0, state: 'here' });
  const go = (pucks: PuckPose[]) => play(p, visit(), [1], { pucks, }).last.values['0/g']!.Points as unknown as Point[];
  assert.deepEqual(go([]), [P(0, 0), P(300, 0)]);
  let o = go([at(1, 800)]); near(far(o[0]!, P(0, 10)), 120, 6); assert.deepEqual(o[1], P(300, 0), 'the other puck is away');
  o = go([at(1, 800), at(2, 1100)]); assert.ok(far(o[1]!, P(300, 10)) >= 119.9);
});
test('PushAway: numbers that are none, and too many places', () => {
  for (const bad of [{ Radius: 0 }, { Radius: [] }, { Strength: [] }, { Radius: NaN as Value }, { Soft: NaN as Value }] as In[]) for (const p of pushed(V([P(1, 0)]), V([P(0, 0)]), bad).Points) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), JSON.stringify(bad));
  const lots = V(Array.from({ length: MOST_PUSHES + 5 }, (_, i) => P(i * 1000, 0))); assert.match(said('push-away', { Points: V([P(0, 0)]), Places: lots })[0]!, /first 100 of 105/);
});
test('PushAway: 1,000 points and 16 places in well under an image', t => {
  const l = V(Array.from({ length: 1000 }, (_, i) => P((i % 40) * 25 - 500, Math.floor(i / 40) * 40 - 500))), places = V(Array.from({ length: 16 }, (_, i) => P((i % 4) * 250 - 375, Math.floor(i / 4) * 250 - 375))), ctx = { set: {} } as any, i = { Points: l, Places: places, Radius: 120, Strength: 1, Soft: 0.5 };
  for (let k = 0; k < 50; k++) CODE.push.update(ctx, i, undefined); const all: number[] = []; for (let k = 0; k < 100; k++) { const a = performance.now(); CODE.push.update(ctx, i, undefined); all.push(performance.now() - a); }
  all.sort((a, b) => a - b); t.diagnostic(`${all[50]!.toFixed(2)} ms, slowest ${all[99]!.toFixed(2)} ms`); assert.ok(all[50]! < 5, `${all[50]} ms`);
});

// ── SamplePath ──
const on = (path: string, Part: Value, more: In = {}) => now('sample-path', { 'SVG Path': path, Part, ...more });
test('SamplePath: a line, its ends, its direction and its length', () => {
  const o = on('M0 0 L300 0 L300 100', [0, 0.25, 0.75, 1]); near(o.Length, 400); is(o.Points[0], 0, 0); is(o.Points[1], 100, 0); is(o.Points[2], 300, 0); is(o.Points[3], 300, 100); assert.deepEqual([o.Angle[0], o.Angle[3]], [0, 90]);
  const one = on('M0 0 L0 -50', 0.5); is(one.Points, 0, -25); near(one.Angle, 270); near(on('M0 0 L-50 0', 0.5).Angle, 180);
  assert.deepEqual(on('M0 0 L300 0', []).Points, []);
});
test('SamplePath: on a curve and on an arc the speed is even, and the direction is that of the line', () => {
  // A quarter of a circle, radius 100, around 0,0.
  const o = on('M100 0 A100 100 0 0 1 0 100', Array.from({ length: 11 }, (_, i) => i / 10)); near(o.Length, Math.PI * 50, 0.2);
  o.Points.forEach((p: Point, i: number) => { is(p, 100 * Math.cos(i * Math.PI / 20), 100 * Math.sin(i * Math.PI / 20), 0.2); near(o.Angle[i], 90 + i * 9, 0.3); });
  const c = on('M0 0 C200 0 -100 300 400 300', Array.from({ length: 101 }, (_, i) => i / 100)), steps = c.Points.slice(1).map((p: Point, i: number) => far(p, c.Points[i])); assert.ok(Math.max(...steps) / Math.min(...steps) < 1.03, `${Math.min(...steps)} to ${Math.max(...steps)}`);
  // A handle that lies on its end still has a direction.
  const flat = on('M0 0 C0 0 100 0 100 0', [0, 1]); assert.deepEqual(flat.Angle, [0, 0]);
});
test('SamplePath: several parts one after the other, and the way home', () => {
  const two = 'M0 0 L100 0 M0 50 L100 50'; let o = on(two, [0.25, 0.75]); near(o.Length, 200); is(o.Points[0], 50, 0); is(o.Points[1], 50, 50);
  near(on('M0 0 L100 0 L100 100', 0, { Closed: true }).Length, 200 + Math.SQRT2 * 100); o = on('M0 0 L100 0 L100 100 L0 100 Z', [0.875]); near(o.Length, 400); is(o.Points[0], 0, 50); near(o.Angle[0], 270);
});
test('SamplePath: past the end it begins again, or stays; 1 is the end', () => {
  const l = 'M0 0 L100 0', x = (Part: number, Loop = true) => (on(l, Part, { Loop }).Points as Point).x;
  near(x(1), 100); near(x(2.25), 25); near(x(-0.25), 75); near(x(1.5, false), 100); near(x(-3, false), 0);
});
test('SamplePath: Transform moves, turns and sizes the line and its direction', () => {
  const Transform = { kind: 'transform', m: [0, 0, 2, 0, 0, 1, 0, 0, -2, 0, 0, 0, 10, 0, 20, 1] } as unknown as Value, o = on('M0 0 L100 0', [0, 1], { Transform });
  is(o.Points[0], 10, 20); is(o.Points[1], 10, 220); near(o.Angle[0], 90); near(o.Length, 200);
});
test('SamplePath: what is empty or broken says so, and nothing falls', () => {
  assert.match(said('sample-path', { 'SVG Path': '' })[0]!, /SVG Path is empty/); assert.match(said('sample-path', { 'SVG Path': 'M10 10' })[0]!, /no line/);
  for (const bad of ['', '   ', 'M10 10', 'hello', 'M0 0 L', 'M0 0 L1e308 1e308 L-1e308 0', 'M0 0 Q']) { const r = frame('sample-path', { 'SVG Path': bad, Part: [0, 0.5] }), v = r.last.values['0/a'] as any; assert.equal(v.Points.length, 2, bad); for (const p of v.Points) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), bad); if (bad !== 'M0 0 Q') assert.ok(r.problems.length, bad); }
  assert.ok(Number.isFinite((on('M0 0 L100 0', NaN as Value).Points as Point).x));
});
test('SamplePath: a long path is measured once', t => {
  const long = `M0 0 ${Array.from({ length: 400 }, (_, i) => `C${i * 9} 40 ${i * 9 + 4} -40 ${i * 10 + 10} ${(i % 7) * 9}`).join(' ')}`, i = { 'SVG Path': long, Part: Array.from({ length: 1000 }, (_, k) => k / 1000), Loop: true, Closed: false, Transform: null };
  const time = () => { const a = performance.now(); CODE.sample.update({ set: {} }, i, undefined); return performance.now() - a; }, first = time(); for (let k = 0; k < 30; k++) time(); const l = Array.from({ length: 31 }, time).sort((a, b) => a - b);
  t.diagnostic(`first ${first.toFixed(1)} ms, then ${l[3]!.toFixed(2)} ms for 1,000 places`); /* The fastest tenth: a busy PC only makes a time longer. */ assert.ok(l[3]! < 3);
});

// ── Heading ──
const m = (v: any): number[] => v.m, turn = (v: any): number => (Math.atan2(m(v)[2]!, m(v)[0]!) * 180 / Math.PI + 360) % 360;
const times = (hz: number, s: number) => Array.from({ length: Math.round(hz * s) + 1 }, (_, i) => 1000 + i * 1000 / hz);
test('Heading: it looks where it goes, at any frame rate, and keeps looking there when it rests', () => {
  for (const hz of [30, 60, 120]) for (const [dx, dy, want] of [[100, 0, 0], [0, 100, 90], [0, -100, 270], [70, 70, 45]] as const) {
    const o = over('heading', times(hz, 3), t => { const u = Math.min(1.5, (t - 1000) / 1000); return { Points: P(dx * u, dy * u) }; }).at(-1); near(o.Angle, want, 0.5); near(turn(o.Transform), want, 0.5); is(P(m(o.Transform)[12]!, m(o.Transform)[14]!), dx * 1.5, dy * 1.5);
  }
});
test('Heading: a corner is turned softly by the short way; Smooth 0 at once', () => {
  const way = (t: number) => { const u = (t - 1000) / 1000; return { Points: u < 1 ? P(100 * u, 0) : P(100, -100 * (u - 1)) }; };
  const o = over('heading', times(60, 3), way).map(x => x.Angle), steps = o.slice(1).map((a, i) => Math.abs(((a - o[i] + 540) % 360) - 180)); assert.ok(Math.max(...steps) < 12, `${Math.max(...steps)}`); near(o.at(-1), 270, 0.5); assert.ok(o.slice(65).every((a: number) => a > 265 || a < 1e-9 || a >= 269.5 || a > 180), 'never by the long way');
  near(over('heading', times(60, 1.2), t => ({ ...way(t), Smooth: 0 })).at(-1).Angle, 270, 0.5);
});
test('Heading: upright it is mirrored on its way back; else it lies on its back; a drawing may look another way', () => {
  const left = (t: number) => ({ Points: P(-(t - 1000) / 10, 0) }), det = (v: any) => m(v)[0]! * m(v)[10]! - m(v)[8]! * m(v)[2]!;
  let o = over('heading', times(60, 2), left).at(-1); near(o.Angle, 180, 0.1); assert.ok(det(o.Transform) < -0.99); assert.ok(m(o.Transform)[10]! > 0.99, 'its back stays up');
  o = over('heading', times(60, 2), left, { Upright: false }).at(-1); assert.ok(det(o.Transform) > 0.99);
  o = over('heading', times(60, 2), t => ({ Points: P(0, -(t - 1000) / 10) }), { Looks: 'Up' }).at(-1); near(turn(o.Transform), 0, 0.1); near(o.Angle, 270, 0.1);
});
test('Heading: what is put elsewhere is not travel, a trembling thing does not turn, and a list keeps its order', () => {
  const o = over('heading', times(60, 2), t => { const u = (t - 1000) / 1000; return { Points: V([P(100 * u + (u > 1 ? -3000 : 0), 0), P(Math.sin(t) * 0.8, Math.cos(t * 1.7) * 0.8), P(0, 100 * u)]) }; });
  const l = o.at(-1); near(l.Angle[0], 0, 0.1); assert.equal(l.Angle[1], 0); near(l.Angle[2], 90, 0.1); assert.ok(o.every(f => f.Angle[0] < 1 || f.Angle[0] > 359), 'the jump back turned it');
  assert.deepEqual(over('heading', times(60, 1), () => ({ Points: [] })).at(-1), { Transform: [], Angle: [] });
});
test('Heading: a save in between changes nothing, and it stays small', () => {
  const way = (t: number) => ({ Points: V(Array.from({ length: 50 }, (_, i) => P(200 * Math.cos(t / 900 + i), 200 * Math.sin(t / 700 + i)))) }); assert.deepEqual(over('heading', times(60, 3), way, {}, true), over('heading', times(60, 3), way));
});
test('SamplePath into Heading: both say the same direction', () => {
  const path = 'M0 0 C200 0 -100 300 400 300', at = (t: number) => on(path, (t - 1000) / 4000), o = over('heading', times(60, 3), t => ({ Points: at(t).Points, Smooth: 0 })); near(o.at(-1).Angle, at(4000).Angle, 3);
});

// ── Units ──
const pose = (x: number, y: number): PuckPose => ({ puck: 1, at: { x, y }, angle: 30, turned: 30, state: 'here' });
test('Units: from the middle and 1000 high, and back again', () => {
  const p = pictureOf({ width: 1660, height: 930 }); near(p.to(P(830, 0)).y, -500); is(p.to(P(830, 465)), 0, 0); is(p.to(P(1660, 930)), 1660 / 0.93 / 2, 500); is(p.back(p.to(P(12, 34))), 12, 34);
});
test('Puck: Units on Picture; an old project says the same as before, and away the setting may change', () => {
  const go = (Units?: string, pucks: PuckPose[] = [pose(1600, 0)]) => play(project({ a: n('puck', { set: Units ? { Units } : {} }) }, '', { room: ROOM }), visit(), [1, 2], { pucks: t => t === 1 ? pucks : [] }).frames.map(f => f.values['0/a']! as any);
  assert.deepEqual(go()[0].At, P(1600, 0)); assert.deepEqual(go('Millimetres'), go()); for (const f of go('Picture')) { is(f.At, 800, -500); assert.equal(f.Angle, 30); } is(go('Picture', [pose(800, 500)])[0].At, 0, 0); is(go('Picture', [])[0].At, -800, -500);
});
test('Touches: Units on Picture for each place and length; a tap is still the same tap', () => {
  // 500 mm high: a millimetre is two units.
  const small = { width: 800, height: 500 }, room: Project['room'] = { format: 1, outputs: { table: { kind: 'table', name: 'Table', widthMm: 800, heightMm: 500 } } }, to = pictureOf(small).to;
  const run = (Units?: string) => play(project({ a: n('touches', { set: Units ? { Units } : {} }) }, '', { room }), visit(), [100, 200, 300, 400], { touches: t => t < 200 || t > 300 ? [] : [{ id: 1, x: t === 200 ? 400 : 405, y: 250 }], said: t => ({ ups: t === 400 ? [1] : [] }) });
  const old = run(), mm = run('Millimetres'), pic = run('Picture'), v = (r: typeof mm, k: number) => r.frames[k]!.values['0/a'] as any, told = (r: typeof mm) => r.frames.flatMap(f => f.inputs).filter(i => i.kind === 'fired') as any[];
  assert.deepEqual(old.frames.map(f => f.values), mm.frames.map(f => f.values)); assert.equal(v(mm, 2).At.x, 405);
  assert.deepEqual(mm.fired.map(f => f.pin), pic.fired.map(f => f.pin)); assert.ok(pic.fired.some(f => f.pin === 'Tapped'));
  for (const k of [1, 2]) { const a = v(mm, k), b = v(pic, k); for (const [x, y] of [[a.At, b.At], [a.Points[0], b.Points[0]], [a.Start[0], b.Start[0]]]) is(y, to(x).x, to(x).y); near(b.Speed[0], a.Speed[0] * 2); is(b.Move[0], a.Move[0].x * 2, 0); assert.deepEqual(b.Duration, a.Duration); }
  is(v(pic, 2).At, 10, 0); is(v(pic, 2).Move[0], 10, 0); is(v(pic, 3).At, 10, 0);
  for (const [i, f] of told(mm).entries()) if (f.data && typeof f.data === 'object') is(told(pic)[i].data, to(f.data).x, to(f.data).y); assert.ok(told(pic).some(f => f.data?.x === 10));
});
test('HitZone hears a puck in either unit', () => {
  const go = (Units: string, At: Point, Radius: number) => play(project({ a: n('puck', { set: { Units } }), z: n('hit-zone', { in: vals({ 'Zone At': At as unknown as Value, Radius }) }) }, 'a.At > z.Points', { room: ROOM }), visit(), [1], { pucks: [pose(900, 600)] }).last.values['0/z']!.Inside;
  assert.equal(go('Picture', P(100, 100), 20), true); assert.equal(go('Millimetres', P(900, 600), 20), true); assert.equal(go('Picture', P(900, 600), 20), false);
});
