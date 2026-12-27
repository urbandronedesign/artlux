// A puck that slides over the table and is not lifted: what stands beside it stays on the glass.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Project } from '@artlux/ix-contracts';
import { playFrame, startPlay, testFeet, TEST_TABLE } from '@artlux/ix-play';
import { createGlide } from '../src/glide.ts';
import { inside } from '../src/arrange.ts';
import { createShown } from '../src/shown.ts';
import type { Frame } from '../src/shown.ts';
import type { Thing } from '../src/layout.ts';
import { withNodes } from './help.ts';

/** The piece with puck 1 on it, and then only this puck moved. */
const plays = new Map<Project, Frame>();
function frame(p: Project, at: { x: number; y: number }): Frame {
  let f = plays.get(p);
  if (!f) { let { play, out } = startPlay(p, 0, { table: TEST_TABLE }); for (let t = 16; t <= 500; t += 16) ({ play, out } = playFrame(play, { t, touch: testFeet(1, 830, 465), hands: [] })); plays.set(p, f = out); }
  return { ...f, pucks: f.pucks.map(q => ({ ...q, at })) };
}
test('a card changes its side as soon as it would leave the table, goes out and comes in there, and does not go to and fro', () => {
  const p = withNodes({ ring: { use: 'button-ring', name: 'Ring', set: { Items: 'Frog\nNewt\nReed' } }, card: { use: 'card', name: 'About', set: { Side: 'Right', Size: 150 } } }), T = { w: 1660, h: 930 };
  const slide = (path: (i: number) => { x: number; y: number }, n: number) => {
    const shown = createShown(), glide = createGlide(); let cut = 0, longest = 0, changes = 0, side = 0, seen = 1, jump = 0, was: { x: number; y: number; seen: number } | null = null;
    for (let i = 0; i < n; i++) {
      const at = path(i), f = frame(p, at), l = shown(p, f, T, ['bottom'], { t: i * 1000 / 60 }), c = l[0]!.things.find(t => t.kind === 'card') as Thing;
      glide.step('p', l[0]!.things, 1000 / 60, false); const g = glide.at('p', 'card')!;
      if (was && was.seen > 0 && g.seen > 0) jump = Math.max(jump, Math.hypot(g.x - was.x, g.y - was.y)); was = { ...g }; seen = Math.min(seen, g.seen);
      if (Math.sign(c.x) !== side) { if (side) changes++; side = Math.sign(c.x); }
      cut = inside(c, { ...T, at, angle: 0 }, 0) ? 0 : cut + 1; longest = Math.max(longest, cut);
    }
    return { changes, side, longest, seen, jump };
  };
  // 6 mm in each image, 36 cm in a second, to the right edge.
  const to = slide(i => ({ x: Math.min(1590, 700 + i * 6), y: 465 }), 200); assert.equal(to.side, -1); assert.equal(to.changes, 1); assert.ok(to.longest <= 7, `${to.longest} images over the edge`); assert.equal(to.seen, 0); assert.ok(to.jump <= 3);
  // To and fro over the limit for 10 s, without a rest: one change is enough.
  const fro = slide(i => ({ x: 1380 + 60 * Math.sin(i / 8), y: 465 }), 600); assert.ok(fro.changes <= 1, `${fro.changes} changes`);
  // Back in the middle it lies, and its own side has room again.
  assert.equal(slide(i => ({ x: i < 150 ? Math.min(1590, 700 + i * 6) : Math.max(800, 1590 - (i - 150) * 6), y: 465 }), 400).side, 1);
});
test('for a picture a puck lies where it is, and its page stands there at once', () => {
  const p = withNodes({ card: { use: 'card', name: 'About', set: { Side: 'Right', Size: 150 } } }), T = { w: 1660, h: 930 }, shown = createShown(), at = (x: number, still?: boolean) => shown(p, frame(p, { x, y: 465 }), T, ['bottom'], { t: 0, still })[0]!.things[0]!.x;
  assert.ok(at(800) > 0); assert.ok(at(1600, true) < 0); assert.ok(at(800, true) > 0);
  const g = createGlide(), a = { node: 'a', kind: 'card', x: 0, y: 0 } as Thing; g.step('p', [a], 16, false); g.step('p', [{ ...a, x: 300 }], Infinity, false); assert.equal(g.at('p', 'a')!.x, 300); assert.equal(g.at('p', 'a')!.seen, 1);
});
