// Drag: several fingers, several things, places where they click in.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Value } from '@artlux/ix-contracts';
import { event, json, n, play, project, random, visit } from './help.ts';

type In = Record<string, Value>; type F = [id: number, x: number, y: number];
const p = (x: number, y: number) => ({ x, y }), START = [p(0, 0), p(100, 0)] as unknown as Value;
/** One image for each row of fingers, 10 ms apart. The first one is empty: a finger that is there from the start takes nothing. */
const go = (rows: F[][], i: In = {}, set: In = {}, o: Parameters<typeof play>[3] = {}) => {
  const all = [[], ...rows], r = play(project({ t: n('touches'), d: n('drag', { set, in: Object.fromEntries(Object.entries({ Start: START, ...i }).map(([k, value]) => [k, { value }])) }), b: n('button') }, 't.Points > d.Points; t.Id > d.Id; b.Pressed > d.Reset'), visit(), all.map((_, k) => k * 10 + 10), { ...o, touches: t => all[t / 10 - 1]!.map(([id, x, y]) => ({ id, x, y })) as never, save: true });
  const l = (pin: string) => r.of('0/d', pin).slice(1) as any[]; return { at: l('Points').map(v => v.map((q: any) => [q.x, q.y])), held: l('Held'), place: l('Place'), which: l('Which'), ev: r.fired.filter(f => f.node === 'd').map(f => `${f.pin} ${f.t}`), last: json(r.last.values['0/d']) };
};
test('a finger takes what it lands on, keeps its distance, and puts it down', () => {
  const r = go([[[1, 10, 5]], [[1, 30, 25]], [[1, 60, 0]], [], [[2, 60, 0]]]); assert.deepEqual(r.at.map(l => l[0]), [[0, 0], [20, 20], [50, -5], [50, -5], [50, -5]]); assert.deepEqual(r.held.map(l => l[0]), [true, true, true, false, true]); assert.deepEqual(r.ev, ['Taken 20', 'Dropped 50', 'Taken 60']); assert.deepEqual(r.which, [0, 0, 0, 0, 0]); assert.ok(r.at.every(l => l[1][0] === 100));
});
test('a finger that slides over a thing, or was there before, takes nothing', () => {
  assert.deepEqual(go([[[1, 0, 300]], [[1, 0, 0]], [[1, 0, 50]]]).ev, []); assert.deepEqual(go([[[1, 41, 0]]]).ev, []); assert.deepEqual(go([[[1, 40, 0]]]).ev, ['Taken 20']);
  const first = play(project({ t: n('touches'), d: n('drag') }, 't.Points > d.Points; t.Id > d.Id'), visit(), [10, 20], { touches: () => [{ id: 1, x: 0, y: 0 }] as never }); assert.deepEqual(first.fired, []);
});
test('two fingers and two things; two fingers and one thing; fingers that change their order', () => {
  const r = go([[[1, 0, 0], [2, 100, 0]], [[1, 0, 50], [2, 100, 70]], [[2, 100, 90]], []]); assert.deepEqual(r.at.at(-1), [[0, 50], [100, 90]]); assert.deepEqual(r.held, [[true, true], [true, true], [false, true], [false, false]]); assert.deepEqual(r.ev, ['Taken 20', 'Taken 20', 'Dropped 40', 'Dropped 50']);
  const one = go([[[1, 5, 0], [2, 0, 5]], [[1, 5, 30], [2, 0, 99]]], { Start: [p(0, 0)] as unknown as Value }); assert.deepEqual(one.at.at(-1), [[0, 30]]); assert.deepEqual(one.ev, ['Taken 20']);
  // The nearest one wins, and a second finger gets the other.
  assert.deepEqual(go([[[1, 60, 0]]], { Radius: 80 }).held[0], [false, true]); assert.deepEqual(go([[[1, 60, 0], [2, 61, 0]]], { Radius: 80 }).held[0], [true, true]);
});
test('places: the nearest free one within Reach, and one thing in each', () => {
  const Places = [p(300, 0), p(300, 100)] as unknown as Value, both: F[][] = [[[1, 0, 0]], [[1, 310, 10]], [], [[1, 100, 0]], [[1, 305, 20]], []], r = go(both, { Places, Reach: 90 }); assert.deepEqual(r.place, [[-1, -1], [-1, -1], [0, -1], [0, -1], [0, -1], [0, 1]]); assert.deepEqual(r.at.at(-1), [[300, 0], [300, 100]]);
  assert.deepEqual(go(both, { Places, Reach: 90 }, { 'One Each': false }).place.at(-1), [0, 0]); assert.deepEqual([go(both, { Places }).place.at(-1), go(both, { Places }).at.at(-1)], [[0, -1], [[300, 0], [305, 20]]], 'the full place is too near, the free one too far');
  // Taken out again: the place is free.
  assert.deepEqual(go([...both, [[3, 300, 0]], [[3, 300, 400]], []], { Places, Reach: 90 }).place.at(-1), [-1, 1]);
});
test('Reset while it is held, Enabled, Radius for each', () => {
  const r = go([[[1, 0, 0]], [[1, 50, 50]], [[1, 60, 60]], [[1, 70, 70]]], {}, {}, { orders: [event(40, 0, 'd', 'Reset')] }); assert.deepEqual(r.at.map(l => l[0]), [[0, 0], [50, 50], [0, 0], [0, 0]]); assert.deepEqual(r.ev, ['Taken 20']); assert.deepEqual(r.held.at(-1), [false, false]);
  assert.deepEqual(go([[[1, 0, 0], [2, 100, 0]]], { Enabled: [false, true] }).held[0], [false, true]); assert.deepEqual(go([[[1, 30, 0], [2, 130, 0]]], { Radius: [10, 50] }).held[0], [false, true]);
});
test('Start moves what nobody has touched, also when its list gets longer or shorter', () => {
  const run = (starts: Value[], fingers: F[][]) => { const o = { t: n('touches'), d: n('drag', { in: { Start: { channel: 's' } } }) }; return play(project(o, 't.Points > d.Points; t.Id > d.Id', { channels: { s: { name: 's', kind: 'list', start: [], of: 'table', write: 'all' } } as never }), t => visit([], { channels: { s: starts[t / 10 - 1]! } }), starts.map((_, k) => k * 10 + 10), { touches: t => (fingers[t / 10 - 1] ?? []).map(([id, x, y]) => ({ id, x, y })) as never }).of('0/d', 'Points').map((l: any) => l.map((q: any) => q.x)); };
  const s = (...x: number[]) => x.map(v => p(v, 0)) as unknown as Value; assert.deepEqual(run([s(0, 100), s(0, 100), s(0, 100), s(7, 107), s(7, 107, 200), s(7), s(9, 109), []], [[], [[1, 0, 0]], [[1, 50, 0]]]), [[0, 100], [0, 100], [50, 100], [50, 107], [50, 107, 200], [50], [50, 109], []]);
});
test('a puck moves a thing: its At, and Here says when it comes and goes', () => {
  const at = [p(500, 0), p(100, 0), p(100, 0), p(100, 80), p(100, 80), p(0, 0)], here = [false, false, true, true, false, false], r = play(project({ d: n('drag', { in: { Start: { value: START }, Points: { channel: 'p' }, Here: { channel: 'h' } } }) }, '', { channels: { p: { name: 'p', kind: 'point', start: p(0, 0), of: 'table', write: 'all' }, h: { name: 'h', kind: 'switch', start: false, of: 'table', write: 'all' } } as never }), t => visit([], { channels: { p: at[t / 10 - 1]!, h: here[t / 10 - 1]! } }), at.map((_, k) => k * 10 + 10));
  assert.deepEqual(r.of('0/d', 'Held').map((l: any) => l[1]), [false, false, true, true, false, false]); assert.deepEqual((r.of('0/d', 'Points').at(-1) as any)[1], p(100, 80));
});
test('nothing there, odd lists, and the same recording gives the same end', () => {
  assert.deepEqual(go([[]], { Start: [] }).last, { Points: [], Held: [], Place: [], Which: -1 });
  const rnd = random(5), rows: F[][] = []; let l: F[] = []; for (let k = 0; k < 300; k++) { l = l.map(([id, x, y]): F => [id, x + rnd() * 40 - 20, y + rnd() * 40 - 20]).filter(() => rnd() > 0.1); if (rnd() > 0.6) l.push([k + 1, rnd() * 300, rnd() * 100]); if (rnd() > 0.8) l.reverse(); rows.push(l); }
  const Places = [p(150, 50), p(250, 50), p(200, 0)] as unknown as Value, a = go(rows, { Places }), b = go(rows, { Places }); assert.deepEqual(a, b); assert.ok(a.ev.length > 20);
  a.place.forEach((q: number[]) => { const used = q.filter(x => x >= 0); assert.equal(new Set(used).size, used.length); });
});
