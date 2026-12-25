// One long day without closing the app. Two images per second: what counts here is what stays behind, not the pictures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { savePlay } from '../src/index.ts';
import { Stage, feet, rng, runOf } from './help.ts';

test('24 hours, a visitor every two minutes: nothing grows, and it still answers', t => {
  const s = new Stage(autumn()), r = rng(7), sizes: number[] = []; let images = 0, visits = 0, longest = 0, spent = 0;
  while (s.t < 24 * 3600e3) {
    const at = images % 240, v = s.play.visit;
    if (at === 0) s.touch = []; if (at === 40) s.touch = feet(1, 300 + 900 * r(), 200 + 500 * r(), 360 * r(), 100 + images);
    if (at === 45) s.turn(24 * r()); if (at === 46 && runOf(v, 'puck:menu')) { s.press('puck:menu', 'start', 1); visits++; }
    if (at > 60 && at % 9 === 0 && runOf(v, 'block:quiz')) s.press('block:quiz', r() < 0.5 ? 'square' : 'circle');
    if (at === 239 && r() < 0.3) s.hands.push({ t: s.t, kind: 'newVisit' });
    const start = performance.now(); s.frame(500); const ms = performance.now() - start; spent += ms; longest = Math.max(longest, ms); images++;
    if (at === 30) { assert.deepEqual(Object.values(s.play.visit.runs).map(x => x.part).sort().slice(-1), ['root']); sizes.push(JSON.stringify(savePlay(s.play)).length); }
    if (s.log.length > 1e4) s.log.length = 0;
  }
  assert.equal(visits, 720); assert.ok(Math.max(...sizes.slice(-50)) <= Math.max(...sizes.slice(0, 50)) + 60, `${sizes[0]} → ${sizes.at(-1)}`);
  assert.equal(s.play.visit.now, s.t);
  s.touch = []; s.wait(3000); s.touch = feet(1, 500, 500); s.wait(200); assert.ok(runOf(s.play.visit, 'puck:menu', 1));
  t.diagnostic(`${images} images, ${(spent / images * 1000).toFixed(0)} µs each (freezing included), longest ${longest.toFixed(1)} ms, save ${sizes.at(-1)} characters`);
});
