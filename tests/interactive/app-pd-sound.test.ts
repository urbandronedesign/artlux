// The program that plays Pure Data, when it crashes: started again a few times, with a wait, and then not. Its place is taken by one that is made up here.
import '../../packages/ix-map/test/hook.ts';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import type { ChildProcess } from 'node:child_process';
import { createPdSound } from '../../src/interactive/main/pd-sound.ts';

const GIVEN_UP = /ends again and again/;
const play = (id: string, code = 'Wind', volume = 1) => ({ do: 'play', id, code, volume, pan: 0, around: null, pins: {} });
function bench(t: TestContext) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const started: EventEmitter[] = []; let wrong: Record<string, string> = {};
  const p = createPdSound({ places: [process.execPath], silent: true, tell: w => { wrong = w; }, start: () => { const c = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), kill: () => true }); started.push(c); return c as unknown as ChildProcess; } });
  t.after(() => p.stop());
  const crash = () => started.at(-1)!.emit('exit', 1);
  /** As the window does while a puck is turned: a batch with each image, and time goes on. */
  const turn = (images: number, ms = 16) => { for (let i = 0; i < images; i++) { p.orders([play('a', 'Wind', (i % 10) / 10)]); t.mock.timers.tick(ms); } };
  /** It crashes each time it is there, while the puck is turned, until no start comes any more. */
  const crashOut = () => { let dead: EventEmitter | undefined; for (let i = 0; i < 1000; i++) { if (started.at(-1) !== dead) { dead = started.at(-1); crash(); } turn(1, 10); } };
  return { p, started, crash, turn, crashOut, wrong: () => wrong[''] ?? '' };
}

test('it waits after a crash, gives up after five more starts, and batches of orders start nothing', t => {
  const b = bench(t);
  b.p.orders([play('a')]); assert.equal(b.started.length, 1);
  b.crash(); b.turn(5); assert.equal(b.started.length, 1, 'not before the wait is over');
  b.turn(10); assert.equal(b.started.length, 2);
  b.crashOut(); assert.equal(b.started.length, 6); assert.match(b.wrong(), GIVEN_UP);
  b.turn(500); assert.equal(b.started.length, 6, 'given up is given up'); assert.match(b.wrong(), GIVEN_UP);
});

test('a new patch, a changed one and another output start it at once', t => {
  const b = bench(t);
  b.p.sound({ name: '', volume: 1, mute: false, delay: 0 }); b.p.orders([play('a')]); b.crashOut(); const n = b.started.length;
  b.p.orders([play('b', 'Water')]); assert.equal(b.started.length, n + 1, 'a new patch'); assert.equal(b.wrong(), '');
  b.crashOut(); const m = b.started.length;
  b.p.orders([{ do: 'stop', id: 'a', fade: 0 }, play('a', 'Turbine')]); assert.equal(b.started.length, m + 1, 'a changed one');
  b.crash(); const k = b.started.length;
  b.p.orders([play('c', 'Water')]); assert.equal(b.started.length, k + 1, 'also in the middle of a wait');
  b.crashOut(); const j = b.started.length;
  b.p.sound({ name: 'Other', volume: 1, mute: false, delay: 0 }); assert.equal(b.started.length, j + 1, 'another output');
});

test('one that ran well for a long time and then crashes has all its tries again', t => {
  const b = bench(t);
  b.p.orders([play('a')]);
  for (let i = 0; i < 4; i++) { b.crash(); b.turn(100); }
  assert.equal(b.started.length, 5);
  b.turn(10, 4000); b.crash(); b.turn(2); assert.equal(b.started.length, 6, 'at once after a long good run');
  const n = b.started.length; b.crashOut(); assert.equal(b.started.length, n + 5); assert.match(b.wrong(), GIVEN_UP);
});

test('nothing is started when the patches have stopped during the wait, or the app ends', t => {
  const b = bench(t);
  b.p.orders([play('a')]); b.crash(); b.p.orders([{ do: 'stop', id: 'a', fade: 0 }]); t.mock.timers.tick(60_000); assert.equal(b.started.length, 1);
  b.p.orders([play('a')]); assert.equal(b.started.length, 2); b.crash(); b.p.stop(); t.mock.timers.tick(60_000); assert.equal(b.started.length, 2);
});
