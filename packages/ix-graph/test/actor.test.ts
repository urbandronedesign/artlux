// Decompose and Actor: the numbers of a place, and one that goes there and comes back as if it lived.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GraphNode, Value } from '@artlux/ix-contracts';
import { event, json, n, play, project, visit } from './help.ts';

const place = (x = 0, y = 0, z = 0): Value => ({ kind: 'transform', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1] }), GONE: Value = { kind: 'transform', m: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1] };
const all = (i: Record<string, unknown>): Record<string, { value: Value }> => Object.fromEntries(Object.entries(i).map(([k, value]) => [k, { value: value as Value }]));
type Film = { t: number; x: number; y: number; z: number; /** Where its front looks, 0 right, 90 towards the reader. */ a: number; out: Record<string, any> }[];
const BASE = { From: place(), To: place(1000), Speed: 500, Rhythm: 0, 'Turn Time': 1, Soft: 0.5 };
/** `at`: what it gets at each time. */
function film(times: number[], at: (t: number) => Record<string, unknown>, set: Record<string, Value> = {}, o: { save?: boolean; starts?: number[]; item?: number } = {}): { f: Film; fired: string[]; said: string[] } {
  // The inputs come from nodes that a moment decides, as in a piece: here the project is made anew, and the memory goes on.
  const node = (i: Record<string, unknown>): GraphNode => n('actor', { in: all({ ...BASE, ...i }), set });
  let state: any; const f: Film = [], fired: string[] = [], said: string[] = []; let starts = [...o.starts ?? []];
  for (const t of times) {
    const orders = starts.filter(x => x <= t).map(x => event(x, 0, 'act', 'Start')); starts = starts.filter(x => x > t);
    const p = step(project({ act: node(at(t)) }), state, t, orders); state = o.save ? json(p.state) : p.state; const out = p.values['0/act']! as Record<string, any>, m = (Array.isArray(out.Transform) ? out.Transform[o.item ?? 0] : out.Transform).m as number[];
    f.push({ t, x: m[12]!, y: m[13]!, z: m[14]!, a: Math.atan2(m[10]!, m[8]!) * 180 / Math.PI, out }); fired.push(...p.inputs.filter((e: any) => e.kind === 'fired' && e.pin !== 'Start').map((e: any) => `${e.pin} ${Math.round(t / 100) / 10}`)); said.push(...p.problems.map((x: any) => x.text));
  }
  return { f, fired, said };
}
import { evaluateFrame, registry, startFrame } from '../src/index.ts';
const step = (p: any, state: any, t: number, orders: any[]): any => evaluateFrame(p, registry, visit(), state ?? startFrame(), { t, orders, pucks: [], touches: [] });
const each = (to: number, by = 20): number[] => Array.from({ length: Math.floor(to / by) + 1 }, (_, k) => k * by), near = (a: number, b: number, by: number, say = ''): void => assert.ok(Math.abs(a - b) <= by, `${say} ${a} is not ${b}`);
const turn = (d: number): number => d - 360 * Math.round(d / 360), at = (f: Film, t: number) => f.find(q => q.t >= t)!;

test('Decompose gives back what Transform was made of, also in a list, mirrored, and for a name that is not there', () => {
  const v = { 'Translate X': 10, 'Translate Y': 20, 'Translate Z': -30, 'Rotate X': 25, 'Rotate Y': -70, 'Rotate Z': 40, 'Scale X': 2, 'Scale Y': 0.5, 'Scale Z': 3 }, read = (i: Record<string, unknown>) => { const p = play(project({ a: n('transform-3d', { in: all(i) }), d: n('decompose') }, 'a.Transform > d.Transform'), visit(), [0]); return p.last.values['0/d']! as Record<string, any>; };
  const o = read(v); for (const [k, x] of Object.entries(v)) near(o[k.replace('Translate ', '')], x, 1e-5, k); assert.deepEqual([o.Point, o.Found], [{ x: 10, y: -30 }, 1]);
  const l = read({ 'Translate X': [1, 2, 3], 'Rotate Y': [0, 90, 180] }); assert.deepEqual([l.X, l['Rotate Y'], l.Found], [[1, 2, 3], [0, 90, 180], [1, 1, 1]]);
  near(read({ 'Rotate X': 90, 'Rotate Y': 30 })['Rotate Y'], 30, 1e-4); near(read({ 'Scale X': -2, 'Rotate Y': 30 })['Scale X'], -2, 1e-5); near(read({ 'Scale X': -2, 'Rotate Y': 30 })['Rotate Y'], 30, 1e-4);
  const none = play(project({ d: n('decompose', { in: all({ Transform: [GONE, place(5)] }) }), e: n('decompose') }), visit(), [0]).last.values; assert.deepEqual([(none['0/d'] as any).Found, (none['0/d'] as any).X, (none['0/d'] as any)['Scale X'], (none['0/e'] as any).Found], [[0, 1], [0, 5], [0, 1], 0]);
});
test('it turns first, goes softly, looks where it goes, stands there, and comes home as it stood', () => {
  const { f, fired } = film(each(12000), t => ({ Go: t >= 1000 && t < 6000 }));
  let far = 0, last = f[0]!, speed = 0;
  for (const q of f.slice(1)) {
    const dx = q.x - last.x, v = Math.abs(dx) / 0.02; far = Math.max(far, Math.abs(v - speed)); speed = v; near(q.z, 0, 1e-6);
    if (v > 1) near(turn(q.a - (dx > 0 ? 0 : 180)), 0, 0.5, `at ${q.t} it slides`);
    assert.ok(Math.abs(turn(q.a - last.a)) < 12, `at ${q.t} it turns in one image`); last = q;
  }
  assert.ok(far < 40, `no jerk: ${far}`); near(f[0]!.a, 90, 1e-6); near(at(f, 4500).x, 1000, 1e-6); assert.equal(at(f, 4500).out.There, true); near(f.at(-1)!.x, 0, 1e-9); near(f.at(-1)!.a, 90, 1e-6);
  assert.deepEqual(fired.map(s => s.split(' ')[0]), ['Arrived', 'Back']);
  for (const q of f) assert.equal(+q.out['At Home'] + +q.out['On The Way'] + +q.out.There, 1);
  assert.deepEqual([at(f, 500).out.Way, at(f, 4500).out.Way, f.at(-1)!.out.Way], [0, 1, 0]);
});
test('one long step ends where many small ones do, also through a save', () => {
  const go = (t: number) => ({ Go: t >= 100 && t < 5000, To: place(700, 200, -400), Arc: 100, Rhythm: 0.7 }), fine = film(each(9000), go, { Upright: false }).f;
  for (const late of [900, 1700, 2500, 4900, 5600, 6500, 7400, 9000]) { const rough = film([0, 80, 100, ...(late > 5000 ? [4980, 5000] : []), late], go, { Upright: false }, { save: true }).f.at(-1)!, q = at(fine, late); for (const k of ['x', 'y', 'z', 'a'] as const) near(rough[k], q[k], 1e-6, `${k} at ${late}`); }
});
test('turned back in the middle it brakes softly and turns; Go on in the first image: it stands there', () => {
  const { f } = film(each(6000), t => ({ Go: t < 2200 && t > 0 })); let v = 0, last = f[0]!, most = 0;
  for (const q of f.slice(1)) { const w = (q.x - last.x) / 0.02; assert.ok(Math.abs(w - v) < 80, `jerk at ${q.t}: ${w - v}`); v = w; most = Math.max(most, q.x); last = q; }
  assert.ok(most > 300 && most < 900, `${most}`); near(f.at(-1)!.x, 0, 1e-9);
  const s = film([0], () => ({ Go: true, 'Stop Short': 200 })); near(s.f[0]!.x, 800, 1e-9); near(s.f[0]!.a, 0, 1e-9); assert.deepEqual([s.f[0]!.out.There, s.fired], [true, []]);
});
test('another goal: it goes on from where it is. A goal that is moved takes it along', () => {
  const { f, fired } = film(each(12000), t => ({ Go: t > 0, To: t < 5000 ? place(1000) : t < 9500 ? place(1000, 0, 800) : place(1000 + (t - 9500) / 10, 0, 800), 'Stop Short': 100 })); let last = f[0]!;
  for (const q of f.slice(1)) { assert.ok(Math.hypot(q.x - last.x, q.z - last.z) < 14, `jump at ${q.t}`); last = q; }
  near(at(f, 4900).x, 900, 1e-6); const g = at(f, 9400); near(Math.hypot(g.x - 1000, g.z - 800), 100, 1e-6); near(f.at(-1)!.x - g.x, 250, 2); assert.equal(fired.filter(s => s.startsWith('Arrived')).length, 2);
});
test('Start: there, a stay, and home by itself', () => {
  const { f, fired } = film(each(12000), () => ({ Stay: 1.5 }), {}, { starts: [505] }), there = f.filter(q => q.out.There); near(there.length * 0.02, 1.5, 0.05); assert.deepEqual([fired.length, f.at(-1)!.out['At Home']], [2, true]);
});
test('ten do not move in step; Rhythm 0 is one step', () => {
  const ten = (Rhythm: number) => film([...each(2200), 8000], t => ({ Go: t > 0, From: Array.from({ length: 10 }, (_, k) => place(0, 0, k * 50)), To: Array.from({ length: 10 }, (_, k) => place(1000, 0, k * 50)), Rhythm })).f, xs = (f: Film, t: number) => at(f, t).out.Transform.map((v: any) => Math.round(v.m[12])) as number[];
  assert.equal(new Set(xs(ten(0), 2200)).size, 1); assert.ok(new Set(xs(ten(0.8), 2200)).size > 5); assert.deepEqual(xs(ten(0.8), 8000), new Array(10).fill(1000));
});
test('it creeps and it darts; a new speed holds from where it is', () => {
  const slow = film([0, 100, 61100], t => ({ Go: t > 0, Speed: 2 })).f.at(-1)!; near(slow.x, 119, 3); assert.equal(slow.out['On The Way'], true);
  near(film([0, 100, 2100], t => ({ Go: t > 0, Speed: 4000, Soft: 0.1 })).f.at(-1)!.x, 1000, 1e-6);
  const f = film(each(4000), t => ({ Go: t > 0, Speed: t < 2000 ? 20 : 900 })).f; near(at(f, 2020).x - at(f, 1980).x, 18, 18); near(f.at(-1)!.x, 1000, 1e-6);
});
test('the ground: a slope, hills, and an arc; it points up only when it may', () => {
  const slope: Value = { kind: 'transform', m: [1000, 500, 0, 0, 0, 1, 0, 0, 0, 0, 1000, 0, 0, 0, 0, 1] }, go = (more: Record<string, unknown>, set: Record<string, Value> = {}) => film(each(5000), t => ({ Go: t > 0, To: place(400), ...more }), set).f;
  for (const q of go({ Ground: slope })) near(q.y, q.x / 2, 1e-6);
  const hill = go({ Ground: { kind: 'transform', m: [1000, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1000, 0, 0, 0, 0, 1] }, Heights: [0, 0, 0, 0, 90, 0, 0, 0, 0] }); near(hill[0]!.y, 90, 1e-6); near(hill.at(-1)!.y, 18, 1e-6);
  const up = go({ Arc: 150 }, { Upright: false }); near(Math.max(...up.map(q => q.y)), 150, 0.5); const nose = up.map(q => q.out.Transform.m[9] as number); assert.ok(Math.max(...nose) > 0.3 && Math.min(...nose) < -0.3); near(nose.at(-1)!, 0, 1e-9); assert.ok(go({ Arc: 150 }).every(q => Math.abs(q.out.Transform.m[9]) < 1e-9));
});
test('its size and its lean stay; a face to the right; no place means it stays, and that is said', () => {
  const From: Value = { kind: 'transform', m: [2, 0, 0, 0, 0, 3, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1] }, f = film(each(4000), t => ({ Go: t > 0, From, To: place(0, 0, 500) }), { Looks: 'Right' }).f.at(-1)!.out.Transform.m as number[]; near(f[0]!, 0, 1e-9); near(f[2]!, 2, 1e-9); near(f[5]!, 3, 1e-9);
  const s = film(each(1000), t => ({ Go: t > 0, To: GONE })); near(s.f.at(-1)!.x, 0, 1e-9); assert.match(s.said[1]!, /To has no place/);
  const g = film(each(9000), t => ({ Go: t > 0, To: t < 5000 ? place(1000) : GONE })).f; near(g.at(-1)!.x, 1000, 1e-9);
});
