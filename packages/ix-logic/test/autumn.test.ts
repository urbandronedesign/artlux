// The project every package shares, played from start to end as visitors would.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autumn } from '@artlux/ix-contracts/fixtures';
import { step } from '../src/index.ts';
import { Play, sound } from './helper.ts';

test('a whole visit of Autumn table', () => {
  const k = new Play(autumn(), 1000), ok = () => sound(k.p, k.v), only = (node: string) => { ok(); assert.deepEqual(Object.values(k.v.runs).filter(r => r.by === '0/logic').map(r => r.node), [node]); return k.run(node); };
  assert.equal(k.at('0/logic'), 'rest'); only('water'); assert.deepEqual(k.v.channels, { hour: 10.9, screen: 0, speed: 0.5, score: 0 });
  k.place(1); const ui = k.run('puck'); assert.equal(k.at(`${ui}/pages`), 'm'); ok();

  // The puck: to the page Light, turn the hour to the evening, and the page goes back by itself.
  k.fire('light', 'Pressed', ui, 2000); assert.equal(k.at(`${ui}/pages`), 'l'); k.quiet();
  k.hand('hour', 30, 1); assert.equal(k.v.channels.hour, 24); k.logged('clamped'); k.hand('hour', 18.5, 1);
  k.time(21999.9); assert.equal(k.at(`${ui}/pages`), 'l'); k.time(22000); assert.equal(k.at(`${ui}/pages`), 'm');

  // Start, in the evening: the same block *Stones*, by its other node.
  k.fire('start', 'Pressed', ui, 23000); assert.equal(k.at('0/logic'), 'eve'); const eve = only('eve'); assert.deepEqual(k.said(), ['stop 1', `start ${eve}`, `${eve}/tl.Start`]); k.quiet();
  k.fire('start', 'Pressed', ui).logged('unheard', /"start": no arrow waits for it \(Logic, in Evening\)/);
  k.fire('tl', 'Finished', eve, 33000.123); assert.equal(k.at('0/logic'), 'quiz'); let quiz = only('quiz'); assert.equal(k.at(`${quiz}/au`), 'ask');
  k.fire('tl', 'Finished', eve).logged('late');

  // Wrong, three seconds, right, two pages, and the quiz ends by itself.
  k.fire('circle', 'Pressed', quiz, 34000); assert.equal(k.at(`${quiz}/au`), 'again'); k.fire('square', 'Pressed', quiz, 36999).logged('unheard');
  k.time(37000); assert.equal(k.at(`${quiz}/au`), 'ask'); k.fire('square', 'Pressed', quiz, 38000); assert.equal(k.at(`${quiz}/au/ok`), 'p1'); assert.equal(k.v.channels.score, 1);
  k.time(41999); assert.equal(k.at(`${quiz}/au/ok`), 'p2'); k.time(50000); assert.equal(k.at('0/logic'), 'rest'); only('water'); k.quiet();
  assert.equal(k.v.machines['0/logic']!.since, 42000, 'the quiz ended at its own time, not at the time of the frame');

  // By day; then a new visit in the middle of the quiz.
  k.hand('hour', 9, 1).fire('start', 'Pressed', ui); const day = only('day'); k.fire('tl', 'Finished', day); quiz = only('quiz'); k.fire('square', 'Pressed', quiz);
  assert.equal(k.v.channels.score, 2); k.send({ kind: 'newVisit' }); only('water'); assert.deepEqual(k.v.channels, { hour: 10.9, screen: 0, speed: 0.5, score: 0 }); assert.equal(k.v.pucks[1]!.here, true);
  k.fire('square', 'Pressed', quiz).logged('late'); k.lift(1); assert.deepEqual(Object.keys(k.v.machines), ['0/logic']); assert.equal(Object.keys(k.v.runs).length, 2); ok();
});

test('a frame where nothing happens costs a few microseconds', () => {
  const k = new Play(autumn()).place(1); k.fire('light', 'Pressed', k.run('puck')).fire('start', 'Pressed', k.run('puck'));
  let v = k.v, best = Infinity; const t0 = v.now;
  for (let round = 0; round < 20; round++) {
    const a = process.hrtime.bigint(); for (let i = 1; i <= 2000; i++) v = step(k.p, v, { t: t0 + round + i / 2001, kind: 'time' }).visit;
    best = Math.min(best, Number(process.hrtime.bigint() - a) / 2000 / 1000);
  }
  console.log(`idle step: ${best.toFixed(2)} µs`); assert.ok(best < 20, `${best} µs`);
});
