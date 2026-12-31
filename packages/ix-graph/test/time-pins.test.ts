// What the nodes of time got later: Easing, Delay and Reset of the Animator, New Wave of the LFO.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Value } from '@artlux/ix-contracts';
import { chan, cuts, event, n, near, play, project, random, rate, visit } from './help.ts';

const anim = (set: Record<string, Value> = {}, i: Record<string, Value> = {}) => project({ a: n('animator', { set: { Seconds: 1, ...set }, in: Object.fromEntries(Object.entries(i).map(([k, value]) => [k, { value }])) }), g: n('button'), r: n('button') }, 'g.Pressed > a.Play; r.Pressed > a.Reset');
const go = (p: ReturnType<typeof anim>, times: number[], ...orders: ReturnType<typeof event>[]) => { const r = play(p, visit(), times, { orders, save: true }); return { v: r.of('0/a', 'Value') as number[], ends: r.fired.map(f => f.t) }; }, at = (t: number, pin = 'Play') => event(t, 0, 'a', pin);
test('Animator: each Easing begins at 0, ends at exactly 1 and stays there', () => {
  for (const Easing of ['Straight', 'Soft', 'Soft start', 'Soft end', 'Overshoot', 'Bounce', '?']) {
    const { v } = go(anim({ Easing }), [100, 350, 600, 850, 1100, 1500], at(100)); assert.equal(v[0], 0, Easing); assert.equal(v[4], 1, Easing); assert.equal(v[5], 1, Easing);
    if (Easing === 'Straight' || Easing === '?') { near(v[1], 0.25); near(v[3], 0.75); }
    const back = go(anim({ Easing, Mode: 'Go and come back' }), [100, 600, 1100, 1500], at(100)).v; assert.deepEqual(back, [0, 1, 0, 0], Easing);
  }
  assert.ok(Math.max(...go(anim({ Easing: 'Overshoot' }), rate(60, 1200), at(100)).v) > 1.05); near(go(anim({ Easing: 'Soft' }), [350], at(100)).v[0], 0.0625); near(go(anim({ Easing: 'Soft end' }), [350], at(100)).v[0], 1 - 0.75 ** 3);
});
test('Animator: Delay waits at 0, a second Play begins the wait again, and Finished comes later', () => {
  const p = anim({}, { Delay: 0.5 }); assert.deepEqual(go(p, [100, 400, 600, 1100, 1600, 2000], at(100)), { v: [0, 0, 0, 0.5, 1, 1], ends: [1600] });
  assert.deepEqual(go(p, [100, 500, 700, 1000, 1500, 2500], at(100), at(500)), { v: [0, 0, 0, 0, 0.5, 1], ends: [2000] });
  assert.deepEqual(play(project({ a: n('animator', { set: { Seconds: 1 }, in: { Delay: { value: 0.5 } } }) }), visit(), [400, 1000, 2000]).of('0/a', 'Value'), [0, 0.5, 1], 'without a wire: from the start of its block');
  assert.deepEqual(go(anim({ Mode: 'Repeat' }, { Delay: 0.5 }), [100, 550, 1100, 1850], at(100)).v, [0, 0, 0.5, 0.25]);
});
test('Animator: Reset puts it back to 0, and nothing ends', () => {
  assert.deepEqual(go(anim(), [100, 600, 700, 1500, 2000, 2500], at(100), at(700, 'Reset'), at(2000)), { v: [0, 0.5, 0, 0, 0, 0.5], ends: [] });
  assert.deepEqual(go(anim(), [100, 1500, 1600], at(100), at(1600, 'Reset')), { v: [0, 1, 0], ends: [1100] });
});
const waves = (speed: (t: number) => number, times: number[]) => play(project({ a: n('lfo', { in: { Speed: { channel: 's' } } }), c: n('counter') }, 'a.New Wave > c.Up', { channels: { s: chan({ start: speed(0) }) } }), t => visit([], { channels: { s: speed(t) } }), times).fired.filter(f => f.pin === 'New Wave').map(f => f.t);
test('LFO: New Wave fires once in each wave, at its moment, whatever the frame rate', () => {
  for (const times of [rate(60, 5500), rate(24, 5500), cuts(random(8), 90, 5500)]) { const l = waves(() => 1, times); assert.equal(l.length, 5); l.forEach((t, k) => near(t, (k + 1) * 1000, 1e-6)); }
  assert.deepEqual(waves(() => 0, rate(60, 3000)), []); assert.equal(waves(() => 200, rate(60, 1000)).length, 60 - 1, 'several in one image are one event, and the first image is silent');
  // Quicker and quicker: from 0 to 2 waves each second in 4 s is 4 waves, at 2 s * sqrt(k).
  const l = waves(t => t / 2000, [0, ...rate(60, 4100)]); assert.equal(l.length, 4); l.slice(0, 3).forEach((t, k) => near(t, 2000 * Math.sqrt(k + 1), 1e-6));
});
test('LFO: nobody listens, so nothing is fired', () => { assert.deepEqual(play(project({ a: n('lfo') }), visit(), rate(60, 3000)).fired, []); });
