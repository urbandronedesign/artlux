// The size of the 3D pictures, chosen from numbers alone: here a made-up card, screen and processor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Fit, SCALES } from '../src/core/fit.ts';

interface World { /** Of a 3D picture at full size, and of all the rest, in ms. */ mine: number; rest?: number; /** What does not get less with the pixels. */ fixed?: number; cpu?: number; /** What else holds the page up. */ other?: number; hz?: number; clock?: boolean; clean?: boolean; /** Nothing is made ready beside it. */ even?: boolean; drew?: boolean; noise?: number }
/** Plays for so many ms. Gives each scale that was drawn with, and since when. */
function play(f: Fit, ms: number, world: (t: number, n: number) => World, from = 0): { t: number; scale: number }[] {
  const out: { t: number; scale: number }[] = []; let t = from, n = 0, dice = 5, asked = -9; const next = () => (dice = (dice * 16807) % 2147483647) / 2147483647, end = from + ms;
  while (t < end) {
    const w = world(t, n), s = f.scale, { rest = 1, fixed = 0.25, cpu = 3, other = 0, hz = 60, clock = true, clean = true, even = true, drew = true, noise = 0.05 } = w;
    if (out.at(-1)?.scale !== s) out.push({ t, scale: s });
    const mine = w.mine * (fixed + (1 - fixed) * s * s) * (1 + (next() - 0.5) * noise), all = rest + mine, tick = 1000 / hz;
    // The clock of the card answers for every third image.
    if (clock && clean && n - asked >= 3) { asked = n; f.card(t, all, drew ? mine : 0); }
    t += Math.max(1, Math.ceil(Math.max(all, cpu, other) / tick - 0.02)) * tick; n++;
    f.image(t, cpu, clean && even, drew, clock, all > Math.max(cpu, other, tick));
  }
  return out;
}
const sizes = (l: { scale: number }[]): number[] => l.map(x => x.scale);

test('a strong card is left alone, also when it rests and runs slower', () => {
  assert.deepEqual(sizes(play(new Fit(), 60_000, () => ({ mine: 4 }))), [1]);
  assert.deepEqual(sizes(play(new Fit(), 60_000, () => ({ mine: 14.5, rest: 1 }))), [1]);
});
test('a weak card comes to a size that it can draw, in few steps, and stays there', () => {
  for (const [mine, to] of [[20, 0.7], [16.9, 0.85], [30, 0.5]] as const) {
    const f = new Fit(), l = play(f, 120_000, () => ({ mine })); assert.equal(f.scale, to, `${mine}: ${JSON.stringify(l)}`); assert.ok(l.length <= 3, JSON.stringify(l)); assert.ok(l.at(-1)!.t < 5000, JSON.stringify(l));
  }
  // Far too weak: the smallest, not smaller.
  const f = new Fit(); play(f, 60_000, () => ({ mine: 80 })); assert.equal(f.scale, 0.5);
});
test('one long image, or some, change nothing', () => {
  assert.deepEqual(sizes(play(new Fit(), 60_000, (_, n) => ({ mine: n % 50 === 7 ? 90 : 8 }))), [1]);
});
test('shaders and files that arrive are no reason', () => {
  assert.deepEqual(sizes(play(new Fit(), 10_000, () => ({ mine: 60, clean: false }))), [1]);
  assert.deepEqual(sizes(play(new Fit(), 30_000, t => ({ mine: t < 8000 ? 50 : 6, clean: t >= 8000 }))), [1]);
});
test('while other views are made ready, a slow card is still found, by its own clock', () => {
  const f = new Fit(), l = play(f, 6000, () => ({ mine: 25, cpu: 8, even: false })); assert.ok(f.scale < 1 && l.length === 2 && l[1]!.t < 2500, JSON.stringify(l));
  assert.deepEqual(sizes(play(new Fit(), 20_000, () => ({ mine: 8, cpu: 8, other: 40, even: false }))), [1]);
});
test('the processor is the limit: the pictures stay', () => {
  assert.deepEqual(sizes(play(new Fit(), 60_000, () => ({ mine: 14, cpu: 30 }))), [1]);
  assert.deepEqual(sizes(play(new Fit(), 60_000, () => ({ mine: 6, other: 40 }))), [1]);
  // Something else in the page holds it up, and the card had long finished.
  assert.deepEqual(sizes(play(new Fit(), 110_000, () => ({ mine: 14, other: 30 }))), [1]);
});
test('a load that changes: down for the heavy scene, up again for the light one', () => {
  const f = new Fit(), l = play(f, 90_000, t => ({ mine: t > 20_000 && t < 50_000 ? 28 : 5 }));
  assert.equal(f.scale, 1); const down = l.find(x => x.scale < 1)!, up = l.at(-1)!; assert.ok(down.t > 20_000 && down.t < 24_000, JSON.stringify(l)); assert.ok(up.t > 50_000 && up.t < 75_000, JSON.stringify(l));
});
test('on the edge it does not swing', () => {
  for (let mine = 10; mine < 40; mine += 2.1) for (const fixed of [0, 0.5]) { const l = play(new Fit(), 600_000, () => ({ mine, fixed, noise: 0.3 })); assert.ok(l.length <= 7, `${mine} ${fixed}: ${JSON.stringify(l)}`); }
});
test('what does not help is taken back, and not tried again soon', () => {
  // The cost has nothing to do with the pixels.
  const f = new Fit(), l = play(f, 100_000, () => ({ mine: 25, fixed: 1 })); assert.deepEqual([l.length <= 5, f.scale], [true, 1], JSON.stringify(l));
  const hour = play(new Fit(), 3_600_000, () => ({ mine: 25, fixed: 1 })); assert.ok(hour.length <= 13, String(hour.length));
  // A screen with 30 images a second.
  const slow = new Fit(); play(slow, 100_000, () => ({ mine: 20, hz: 30 })); assert.equal(slow.scale, 1);
});
test('a flight in which the scene gets heavier does not hide what a smaller picture brings', () => {
  for (let grow = 0.5; grow < 6; grow += 0.5) { const f = new Fit(), l = play(f, 12_000, t => ({ mine: Math.min(24, 17 + grow * t / 1000), fixed: 0.5 })); assert.ok(f.scale < 1 && l.length <= 6, `${grow}: ${JSON.stringify(l)}`); }
});
test('nothing of it can be smaller: it says so, and stays', () => {
  const f = new Fit(); assert.deepEqual(sizes(play(f, 20_000, () => ({ mine: 25, drew: false }))), [1]); assert.equal(f.stuck, true);
  play(f, 20_000, () => ({ mine: 3, drew: false }), 20_000); assert.equal(f.stuck, false);
});
test('without the clock of the card it is tried, and judged by the images', () => {
  const none = { clock: false } as const;
  assert.deepEqual(sizes(play(new Fit(), 60_000, () => ({ mine: 9, ...none }))), [1]);
  const f = new Fit(), l = play(f, 25_000, () => ({ mine: 24, ...none })); assert.ok(f.scale < 1, JSON.stringify(l));
  assert.deepEqual(sizes(play(new Fit(), 60_000, () => ({ mine: 24, cpu: 12, ...none }))), [1]);
  // Slow for a reason that nobody sees, and the card had finished: nothing.
  assert.deepEqual(sizes(play(new Fit(), 100_000, () => ({ mine: 5, other: 40, ...none }))), [1]);
  // The card is slow, and its pixels are not the reason: each size once, then full again.
  const g = new Fit(), m = play(g, 100_000, () => ({ mine: 40, fixed: 1, ...none })); assert.deepEqual([m.length <= 9, g.scale], [true, 1], JSON.stringify(m));
});
test('a pause is no slow image, and another piece begins at full size', () => {
  const f = new Fit(); let t = 0; for (let n = 0; n < 500; n++) { t += n % 5 ? 16.7 : 400; f.card(t, 14.5, 13); f.image(t, 3, true, true, true, false); } assert.equal(f.scale, 1);
  const l = play(f, 20_000, () => ({ mine: 30 }), t); assert.equal(f.scale, 0.5, JSON.stringify([t, l])); f.forget(); assert.equal(f.scale, SCALES[0]);
});
