import test from 'node:test';
import assert from 'node:assert/strict';
import type { Value, ValueKind } from '@artlux/ix-contracts';
import { chan, cuts, n, near, play, project, random, rate, visit } from './help.ts';

const KIND: Record<string, ValueKind> = { Number: 'number', Angle: 'number', Point: 'point', Colour: 'colour' };
/** Follows a value that changes with the time. */
const follow = (Kind: string, at: (t: number) => Value, times: number[], i: Record<string, Value> = {}) => { const a = at(0); return play(project({ a: n('damper', { set: { Kind }, in: { Input: { channel: 's' }, ...Object.fromEntries(Object.entries(i).map(([k, value]) => [k, { value }])) } }) }, '', { channels: { s: chan({ kind: Array.isArray(a) ? 'list' : KIND[Kind]!, start: a }) } }), t => visit([], { channels: { s: at(t) } }), times, { save: true }); };
const last = (r: ReturnType<typeof follow>) => r.last.values['0/a']!.Output as any;
const STEP = [0, 0.001];

test('Damper: a place, a colour and each copy of a list go as single numbers do', () => {
  const x = last(follow('Number', t => (t ? 10 : 0), [...STEP, 300])); assert.ok(x > 5 && x < 9);
  const p = last(follow('Point', t => (t ? { x: 10, y: -10 } : { x: 0, y: 0 }), [...STEP, 300])); near(p.x, x); near(p.y, -x);
  const c = last(follow('Colour', t => (t ? { r: 1, g: 0, b: 0.5 } : { r: 0, g: 0, b: 0.5 }), [...STEP, 300])); near(c.r, x / 10); assert.deepEqual([c.g, c.b], [0, 0.5]);
  const l = last(follow('Number', t => (t ? [10, 20] : [0, 0]), [...STEP, 300])); near(l[0], x); near(l[1], 2 * x);
});
test('Damper: a list that grows or shrinks: a new copy begins where it is, the others go on', () => {
  const l = (t: number): Value => (t < 100 ? [0, 0] : t < 200 ? [10, 0, 50] : [10]), r = follow('Number', l, [0, 99.99, 100, 150, 250]).of('0/a', 'Output') as number[][];
  assert.equal(r[2]!.length, 3); assert.equal(r[2]![2], 50); assert.ok(r[3]![0]! > 0 && r[3]![0]! < 10); assert.equal(r[4]!.length, 1); assert.ok(r[4]![0]! > r[3]![0]!);
});
test('Damper: an angle goes the short way over 0', () => {
  const r = follow('Angle', t => (t < 1 ? 350 : 10), [0, 1, ...rate(60, 2000).filter(t => t > 1)]).of('0/a', 'Output') as number[]; assert.ok(r.every(v => v >= 350 || v <= 10.001), String(r.slice(0, 20))); near(r.at(-1)!, 10, 0.01);
  const back = follow('Angle', t => (t < 1 ? 10 : 350), [0, 1, ...rate(60, 2000).filter(t => t > 1)]).of('0/a', 'Output') as number[]; assert.ok(back.every(v => v >= 349.99 || v <= 10)); near(back.at(-1)!, 350, 0.01);
  // Round and round, as a puck.
  const puck = follow('Angle', t => (t * 0.2) % 360, rate(60, 9000), { Time: 0.2 }).of('0/a', 'Output') as number[]; for (let k = 60; k < puck.length; k++) { const d = ((puck[k]! - puck[k - 1]!) % 360 + 360) % 360; assert.ok(d > 3 && d < 3.7, String(d)); }
});
test('Damper with Bounce: it goes too far, comes to rest, and is the same at every frame rate', () => {
  const at = (t: number) => (t < 1 ? 0 : 1), go = (Bounce: number, times: number[]) => follow('Number', at, times, { Bounce, Time: 0.3 }), all = (Bounce: number) => go(Bounce, [0, 1, ...rate(120, 12_000).filter(t => t > 1)]).of('0/a', 'Output') as number[];
  assert.ok(Math.max(...all(0)) <= 1); assert.ok(Math.max(...all(0.6)) > 1.1); assert.ok(Math.max(...all(1)) > Math.max(...all(0.6))); for (const b of [0.2, 0.6, 1]) near(all(b).at(-1)!, 1, 1e-3);
  for (const end of [200, 700, 1500]) { const exact = go(0.6, [0, 1, end]).last.values['0/a']!.Output as number; for (const times of [rate(30, end), rate(120, end), cuts(random(4), 40, end)]) near(go(0.6, [0, 1, ...times.filter(t => t > 1)]).last.values['0/a']!.Output, exact, 1e-9); }
  // Also after something that moves evenly.
  const ramp = (times: number[]) => last(follow('Number', t => t / 100, times, { Bounce: 0.5 })); near(ramp([0, 2000]), ramp([0, ...rate(60, 2000)]), 1e-9);
});
test('Damper: Bounce 0 moves bit for bit as before, and the memory of an old visit goes on', () => {
  const times = [0, ...cuts(random(9), 200, 5000)], u = (t: number) => Math.sin(t / 300) * 40; let m: { y: number; u: number; time: number } | null = null, t0 = 0;
  const old = times.map(t => { const v = u(t); let y = v; if (m) { const x = Math.LN10 * (t - t0) / 1000 / ((m.time + 0.5) / 2), a = -Math.expm1(-x); y = m.y + (m.u - m.y) * a + (v - m.u) * (x > 0 ? 1 - a / x : 0); } m = { y, u: v, time: 0.5 }; t0 = t; return y; });
  const r = follow('Number', u, times); assert.deepEqual(r.of('0/a', 'Output'), old); assert.ok(JSON.stringify(r.last.state).includes(JSON.stringify(m)), 'and is saved in the same form');
});
test('Damper: another Kind while it runs begins anew', () => {
  const p = (Kind: string) => project({ a: n('damper', { set: { Kind }, in: { Input: { value: Kind === 'Point' ? { x: 1, y: 2 } : 3 } } }) }); assert.deepEqual(play(p('Point'), visit(), [0, 16]).last.values['0/a']!.Output, { x: 1, y: 2 }); assert.equal(play(p('Number'), visit(), [0, 16]).last.values['0/a']!.Output, 3);
});
