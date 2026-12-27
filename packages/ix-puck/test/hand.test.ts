// The wheel and the middle button of a mouse as fingers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHand } from '../src/hand.ts';
import type { Point } from '@artlux/ix-contracts';

const MOST = 4;
function made() {
  const fingers = new Map<number, Point & { stays: boolean }>(); let id = 1, t = 0; const jobs = new Set<() => void>();
  const sim = { fingers, finger: (p: Point, stays = false) => { if (fingers.size >= MOST) return null; fingers.set(id, { ...p, stays }); return id++; }, moveFinger: (i: number, p: Point) => { const f = fingers.get(i); if (f) Object.assign(f, p); }, lift: (i: number) => { fingers.delete(i); } };
  const hand = createHand(sim, () => MOST - fingers.size, { now: () => t, every: f => { jobs.add(f); return () => { jobs.delete(f); }; } });
  const run = (ms: number) => { for (const end = t + ms; t < end;) { t += 16; for (const f of [...jobs]) f(); } }, apart = () => { const [a, b] = [...fingers.values()]; return b!.x - a!.x; };
  return { sim, hand, run, apart, fingers, jobs };
}
const AT = { x: 500, y: 300 };
test('the wheel: two fingers land, wait until they are a gesture, spread around the pointer, and are lifted', () => {
  const m = made(); assert.ok(m.hand.zoom(AT, 1.2)); assert.equal(m.fingers.size, 2); assert.equal(m.apart(), 80);
  m.run(80); assert.equal(m.apart(), 80, 'nothing moves before the gesture is chosen');
  m.run(200); assert.ok(Math.abs(m.apart() - 96) < 0.2, `${m.apart()}`); assert.equal([...m.fingers.values()].reduce((s, f) => s + f.x, 0) / 2, 500);
  m.run(700); assert.equal(m.fingers.size, 0); assert.equal(m.jobs.size, 0, 'no clock goes on');
});
test('several turns of the wheel are one movement; back pinches', () => {
  const m = made(); for (let i = 0; i < 3; i++) { m.hand.zoom(AT, 1.2); m.run(100); } assert.equal(m.fingers.size, 2); m.run(250); assert.ok(Math.abs(m.apart() - 80 * 1.2 ** 3) < 0.3);
  m.run(700); m.hand.zoom(AT, 0.5); m.run(320); assert.ok(m.apart() < 41 && m.apart() > 39);
});
test('at its end the hand is lifted at once, so that one can go on turning', () => {
  const m = made(); m.hand.zoom(AT, 100); m.run(600); assert.equal(m.fingers.size, 0); m.hand.zoom(AT, 1.2); assert.equal(m.apart(), 80);
});
test('another place is another hand, and two at once there are never', () => {
  const m = made(); m.hand.zoom(AT, 1.2); m.hand.zoom({ x: 900, y: 300 }, 1.2); assert.equal(m.fingers.size, 2); assert.equal([...m.fingers.values()][0]!.x, 860);
});
test('the middle button: three side by side, moved together, and no finger too many', () => {
  const m = made(), h = m.hand.move(AT)!; assert.equal(m.fingers.size, 3); h.to({ x: 510, y: 250 }); assert.deepEqual([...m.fingers.values()].map(f => [f.x, f.y]), [[470, 250], [510, 250], [550, 250]]); h.up(); assert.equal(m.fingers.size, 0);
  m.sim.finger(AT, true); m.sim.finger(AT, true); assert.equal(m.hand.move(AT), null); assert.equal(m.fingers.size, 2, 'those of the author stay'); assert.ok(m.hand.zoom(AT, 1.2));
  m.fingers.clear(); m.run(30); assert.equal(m.jobs.size, 0, 'taken away by a new visit'); 
});
