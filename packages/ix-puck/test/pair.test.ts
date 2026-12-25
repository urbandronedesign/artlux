// Two pucks close together: every page on its own side, always the same, and at once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Point } from '@artlux/ix-contracts';
import { overlap, together } from '../src/pair.ts';
import type { Stood } from '../src/pair.ts';
import { buttons, things, withNodes } from './help.ts';

const T = { w: 1660, h: 930 }, stood = (p: Parameters<typeof things>[0], at: Point, angle = 0): Stood => ({ bare: things(p), at, angle });
const PAGES = { two: buttons(2), five: buttons(5), dial: withNodes({ hour: { use: 'dial', set: { Channel: 'hour' } }, back: { use: 'button', name: 'Back' } }), drawn: withNodes({ a: { use: 'button', name: 'Start', set: { Place: { x: -70, y: -50 } } }, b: { use: 'button', name: 'Light', set: { Place: { x: 70, y: -50 } } } }), row: withNodes({ g: { use: 'group', set: { Layout: 'Row' } }, a: { use: 'button', name: 'A', set: { In: 'g' } }, b: { use: 'button', name: 'Bee', set: { In: 'g' } } }) };
const FAR = [74, 100, 140, 200, 300, 420];

test('at every distance and in every direction the two pages do not touch; the last one waits only when there is no room', () => {
  const waits: number[] = [], slow: number[] = [];
  for (const [i, a] of Object.entries(PAGES)) for (const [k, b] of Object.entries(PAGES)) for (const far of FAR) for (const way of [0, 40, 90, 135, 180, 270]) for (const [x, y] of [[830, 465], [60, 60], [830, 880]] as const) for (const turn of [0, 180]) {
    const q = { x: x + Math.sin(way * Math.PI / 180) * far, y: y - Math.cos(way * Math.PI / 180) * far };
    if (q.x < 40 || q.y < 40 || q.x > T.w - 40 || q.y > T.h - 40) continue;
    const l = [stood(a, { x, y }), stood(b, q, turn)], t0 = performance.now(), r = together(l, T); slow.push(performance.now() - t0);
    assert.equal(r[0]!.waits, false, 'the first one never waits'); if (r[1]!.waits) { waits.push(far); assert.deepEqual(r[1]!.things, []); continue; }
    assert.equal(overlap(r[0]!.things, l[0]!, r[1]!.things, l[1]!), false, `${i} at ${x}, ${y} and ${k} ${far} mm away, ${way}°, turned ${turn}°`);
  }
  slow.sort((a, b) => a - b); const n = slow.length, by = (far: number) => waits.filter(w => w === far).length;
  console.log(`${n} pairs, ${waits.length} wait (${FAR.map(f => `${f} mm: ${by(f)}`).join(', ')}); ${slow[n >> 1]!.toFixed(2)} ms, the slowest 1 % ${slow[Math.floor(n * 0.99)]!.toFixed(1)} ms`);
  assert.equal(by(420), 0); assert.ok(waits.length < n / 4);
});
test('far apart each page is as if it were alone, and the answer is always the same', () => {
  const l = [stood(PAGES.five, { x: 400, y: 465 }), stood(PAGES.dial, { x: 1200, y: 465 })], r = together(l, T); assert.deepEqual(r[0], together([l[0]!], T)[0]); assert.deepEqual(r[1], together([l[1]!], T)[0]);
  const near = [stood(PAGES.five, { x: 700, y: 465 }), stood(PAGES.dial, { x: 860, y: 500 })]; assert.deepEqual(together(near, T), together(near, T));
});
