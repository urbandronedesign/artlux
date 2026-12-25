// The test project played as a visitor would: real feet on the glass, a finger, a dial.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { Stage, feet, runOf, strip } from './help.ts';

const light = (hour: number) => Math.round(255 * (1 - Math.cos(Math.PI * hour / 12)) / 2);

for (const hz of [30, 60, 144]) test(`Rest, Evening, Quiz (wrong, then right), Rest, Day, at ${hz} images per second`, () => {
  const s = new Stage(autumn()), dt = 1000 / hz, wait = (ms: number) => s.wait(ms, dt);
  assert.equal(s.at(), 'rest');
  assert.deepEqual(s.layers('wall'), []); assert.deepEqual(s.layers('side'), []);
  assert.equal(strip(s.out).length, 360);
  const seen = new Set<number>(); for (let i = 0; i < 60; i++) { s.frame(1000 / 30); seen.add(strip(s.out)[0]!); }
  assert.ok(seen.size > 10, 'water moves the strip');

  // The puck lands foot by foot.
  const [a, b, c] = feet(1, 400, 300, 30); s.touch = [a!]; s.frame(dt); s.touch = [a!, b!]; s.frame(dt); s.touch = [a!, b!, c!]; wait(200);
  assert.equal(s.out.pucks.length, 1); assert.equal(s.out.pucks[0]!.state, 'here'); assert.ok(Math.abs(s.out.pucks[0]!.angle - 30) < 0.01);
  assert.equal(s.play.visit.pucks[1]!.here, true);
  const ui = runOf(s.play.visit, 'puck:menu', 1)!.id;
  assert.deepEqual(s.out.values['0/puck']!['Puck UI'], [{ kind: 'page', run: ui, page: 'Menu' }]);

  // The finger is told to whoever hosts the page; the answer comes in the next frame.
  s.touch = [...feet(1, 400, 300, 30), { id: 7, x: 480, y: 300 }]; const told: string[] = [];
  for (let i = 0; i < hz / 5; i++) { s.frame(dt); told.push(...s.out.touches.map(e => e.kind === 'finger' ? e.phase : e.kind)); }
  s.touch = feet(1, 400, 300, 30); s.frame(dt); told.push(...s.out.touches.map(e => e.kind === 'finger' ? e.phase : e.kind));
  assert.deepEqual(told, ['down', 'up']);
  s.press('puck:menu', 'light', 1).frame(dt); s.frame(dt);
  assert.equal((s.out.values['0/puck']!['Puck UI'] as { page: string }[])[0]!.page, 'Light');
  for (let h = 11; h <= 18; h++) s.turn(h).frame(dt);
  assert.equal(s.play.visit.channels.hour, 18);
  s.press('puck:menu', 'back', 1).frame(dt); s.press('puck:menu', 'start', 1).frame(dt); s.frame(dt);
  assert.equal(s.at(), 'eve');
  const eve = runOf(s.play.visit, 'block:stones')!, began = eve.since;
  assert.deepEqual(s.layers('wall'), [[`film:${eve.id}/tl/1`, 'assets/forest.mp4', 1]]); assert.deepEqual(s.layers('side'), []);
  assert.ok(Math.abs(strip(s.out)[0]! - light(18)) <= 1);
  s.turn(24); s.hands.push({ t: s.t, kind: 'turn', channel: 'screen', value: 1 }); s.frame(dt); s.frame(dt);
  assert.equal(strip(s.out)[0], light(24), 'the dial moves the light while the film plays');
  assert.deepEqual(s.layers('wall'), []); assert.deepEqual(s.layers('side'), [[`film:${eve.id}/tl/1`, 'assets/forest.mp4', 1]], 'the same film on the other screen, not restarted');
  wait(5000); assert.deepEqual(s.layers('side'), [[`film:${eve.id}/tl/2`, 'assets/sea.mp4', 1]]);
  wait(5000); assert.equal(s.at(), 'quiz');
  const quiz = runOf(s.play.visit, 'block:quiz')!;
  assert.ok(Math.abs(quiz.since - began - 10000) < 1e-6, `the film ends at its own moment, not at an image: ${quiz.since - began}`);
  assert.deepEqual(s.layers('side'), []);

  const q = `${quiz.id}/au`; assert.equal(s.at(q), 'ask');
  s.press('block:quiz', 'circle').frame(dt); assert.equal(s.at(q), 'again');
  s.press('block:quiz', 'square').frame(dt); assert.equal(s.at(q), 'again', 'deaf for 3 s'); assert.equal(s.said('unheard', /right/).length, 1);
  wait(3050); assert.equal(s.at(q), 'ask'); assert.equal(s.play.visit.channels.score, 0);
  s.press('block:quiz', 'square').frame(dt); assert.equal(s.at(q), 'ok'); assert.equal(s.at(`${q}/ok`), 'p1'); assert.equal(s.play.visit.channels.score, 1);
  wait(2050); assert.equal(s.at(`${q}/ok`), 'p2');
  wait(2050); assert.equal(s.at(), 'rest'); assert.ok(!runOf(s.play.visit, 'block:quiz')); assert.ok(runOf(s.play.visit, 'block:water'));

  // In the morning the same button leads elsewhere, and turning then pressing within one image is heard in that order.
  s.turn(9, s.t + 1).press('puck:menu', 'start', 1, s.t + 2).frame(dt); s.frame(dt);
  assert.equal(s.at(), 'day'); assert.deepEqual(s.layers('side').map(l => l[1]), ['assets/dunes.mp4']);
  s.touch = []; wait(1100);
  assert.equal(s.play.visit.pucks[1]!.here, false); assert.ok(!runOf(s.play.visit, 'puck:menu')); assert.deepEqual(s.out.values['0/puck']!['Puck UI'], []);
  assert.deepEqual(s.said('late'), []); assert.deepEqual(s.said('refused'), []); assert.deepEqual(s.out.problems, []);
});

test('two pucks: each has its own pages, and both start the show', () => {
  const s = new Stage(autumn()); s.touch = [...feet(1, 300, 300), ...feet(2, 900, 500, 200)]; s.wait(200);
  s.press('puck:menu', 'light', 2).frame().frame();
  assert.deepEqual((s.out.values['0/puck']!['Puck UI'] as { page: string }[]).map(p => p.page), ['Menu', 'Light']);
  s.touch = feet(2, 900, 500, 200); s.wait(1100); assert.deepEqual(s.out.pucks.map(p => p.puck), [2]);
  s.press('puck:menu', 'start', 2).frame().frame(); assert.equal(s.at(), 'day');
});
