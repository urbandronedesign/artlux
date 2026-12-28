import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { startEngine } from '../src/index.ts';
import { stage } from './help.ts';

const run = (greet: () => object[] = () => []) => { const s = stage(), e = startEngine({ ...s.options, greet }); e.start(); return { ...s, e }; };
const up = (greet?: () => object[]) => { const s = run(greet); s.now().hello(); return s; };

test('starts, greets before the first frame, asks every second', () => {
  const s = run(() => [{ type: 'output' }, { type: 'doc', doc: { rev: 1 } }]);
  assert.equal(s.e.state, 'starting');
  assert.equal(s.e.tick({ type: 'tick' }), false); assert.equal(s.e.send({ type: 'x' }), false); assert.deepEqual(s.now().heard, []);
  s.now().hello(); assert.equal(s.e.state, 'up'); assert.match(s.texts('state').at(-1)!, /Fàke/);
  assert.equal(s.e.tick({ type: 'tick' }), true);
  assert.deepEqual(s.now().heard.map(m => m.type), ['output', 'doc', 'tick']);
  s.clock.go(5000); assert.deepEqual(s.now().heard.filter(m => m.ping).map(m => m.ping), [1, 2, 3, 4, 5]);
  assert.deepEqual(s.e.stats, { frames: 1, dropped: 1, packetsPerSecond: 44, universes: 2 });
  assert.deepEqual(s.texts('lamps'), ['The engine sends to the lamps.']); assert.equal(s.made.length, 1);
});

test('no hello within 10 s: stopped and started again', () => {
  const s = run(); s.clock.go(9999); assert.equal(s.now().kills, 0);
  s.clock.go(1); assert.equal(s.made[0]!.kills, 1); s.clock.go(200); assert.equal(s.made.length, 2); assert.equal(s.e.state, 'restarting');
  s.now().hello(); assert.equal(s.e.state, 'up');
});

test('a test that draws with the processor may give it longer', () => {
  const s = stage(), e = startEngine({ ...s.options, greet: () => [], ready: 60_000 }); e.start(); s.clock.go(59_999); assert.equal(s.now().kills, 0); s.clock.go(1); assert.equal(s.now().kills, 1);
});

test('it dies: the pauses grow, after three it is once a minute, never the end, and shrink after a calm minute', () => {
  const s = up(), pauses: number[] = [];
  for (let i = 0; i < 12; i++) { s.now().exit(1); const t = s.clock.t, n = s.made.length; while (s.made.length === n) s.clock.go(100); pauses.push(s.clock.t - t); s.now().hello(); }
  assert.deepEqual(pauses, [200, 400, 800, ...Array(9).fill(60000)]);
  s.clock.go(62_000); s.now().exit(1); s.clock.go(200); assert.equal(s.made.length, 14); assert.equal(s.alive(), 1);
  assert.ok(s.texts('lamps').some(t => t.includes('keep their last light')));
});

test('it stops answering, or answers and draws nothing: replaced, greeted again', () => {
  for (const hurt of ['answers', 'draws'] as const) {
    let greeted = 0; const s = up(() => [{ type: 'doc', doc: { rev: ++greeted } }]);
    const frames = (ms: number) => { for (let i = 0; i < ms; i += 20) { s.e.tick({ type: 'tick' }); s.clock.go(20); } };
    frames(3000); assert.equal(s.made.length, 1); s.now()[hurt] = false;
    frames(2900); assert.equal(s.made.length, 1, hurt); frames(2500); assert.equal(s.made.length, 2, hurt);
    s.now().hello(); assert.equal(greeted, 2); frames(5000); assert.equal(s.made.length, 2); assert.equal(s.alive(), 1);
  }
});

test('no frames asked, or a first frame that takes long, is not a fault', () => {
  const s = up(); s.clock.go(60_000); assert.equal(s.made.length, 1);
  s.now().draws = false; for (let i = 0; i < 500; i++) { s.e.tick({ type: 'tick' }); s.clock.go(20); } assert.equal(s.made.length, 1);
});

test('the PC slept for an hour: the engine is not blamed', () => {
  const s = up(); s.e.tick({ type: 'tick' }); s.clock.go(1500); s.now().answers = s.now().draws = false; s.e.tick({ type: 'tick' });
  s.clock.sleep(3_600_000); s.clock.go(1); assert.equal(s.now().kills, 0);
  s.now().answers = s.now().draws = true; for (let i = 0; i < 300; i++) { s.e.tick({ type: 'tick' }); s.clock.go(20); } assert.equal(s.made.length, 1);
});

test('one that will not die: never two at once, and it is said', () => {
  const s = up(); s.now().answers = s.now().diesWhenKilled = false; s.clock.go(60_000);
  assert.equal(s.made.length, 1); assert.ok(s.now().kills > 3); assert.ok(s.texts('problem').some(t => t.includes('does not stop')));
  s.now().exit(1); s.clock.go(200); assert.equal(s.made.length, 2);
});

test('refused is tried again each minute, missing is not; start() tries at once', async () => {
  const s = run(); s.now().print('artlux-engine: no adapter'); s.now().exit(2); s.clock.go(59_999);
  assert.equal(s.e.state, 'refused'); assert.match(s.texts('state').at(-1)!, /no adapter/); assert.equal(s.made.length, 1);
  s.e.start(); assert.equal(s.made.length, 2); s.now().exit(2); s.clock.go(59_999); assert.equal(s.made.length, 2); s.clock.go(1); assert.equal(s.made.length, 3); s.now().fail('ENOENT'); s.clock.go(100_000); assert.equal(s.e.state, 'missing'); assert.equal(s.made.length, 3);
  const b = run(); b.now().exit(2); b.clock.go(60_000); b.now().hello(); assert.equal(b.e.state, 'up');
  const c = run(); c.now().exit(2); await c.e.stop(); c.clock.go(100_000); assert.equal(c.made.length, 1); assert.equal(c.e.state, 'off');
});

test('the reason of a refusal that is read after the end is told all the same', async () => {
  const s = run(), first = s.now(); first.exit(2); assert.match(s.texts('state').at(-1)!, /no usable graphics card/);
  first.print('artlux-engine: no adapter'); assert.match(s.texts('state').at(-1)!, /no adapter/); assert.equal(s.made.length, 1);
  await s.e.stop(); const n = s.events.length; first.print('later still'); assert.equal(s.events.length, n);
});

test('stop: asks, then kills after 2 s; nothing comes back', async () => {
  const s = up(); await s.e.stop(); assert.equal(s.now().kills, 0); assert.ok(s.now().ended); assert.equal(s.e.state, 'off');
  s.clock.go(100_000); assert.equal(s.made.length, 1); assert.equal(s.clock.waiting, 0);
  const h = up(); h.now().quits = false; const p = h.e.stop(); h.clock.go(1999); assert.equal(h.alive(), 1); h.clock.go(1); await p; assert.equal(h.alive(), 0); assert.equal(h.clock.waiting, 0);
  // While it starts, and in the pause before a restart.
  const a = run(); await a.e.stop(); assert.equal(a.alive(), 0);
  const b = up(); b.now().exit(1); await b.e.stop(); b.clock.go(100_000); assert.equal(b.made.length, 1); assert.equal(b.e.state, 'off'); await b.e.stop();
});

test('what an old engine still says is not heard', () => {
  const s = up(), old = s.now(); old.exit(1); s.clock.go(200); const n = s.events.length;
  old.hello(); old.say({ type: 'owns', owns: true }); old.print('frame failed: old'); assert.equal(s.events.length, n); assert.equal(s.e.state, 'restarting');
});

test('an engine far behind gets no more frames, but still gets documents', () => {
  const s = up(); s.now().stdin.writableLength = 9 << 20;
  assert.equal(s.e.tick({ type: 'tick' }), false); assert.equal(s.e.send({ type: 'doc', doc: { rev: 1 } }), true); s.now().stdin.writableLength = 0; assert.equal(s.e.tick({ type: 'tick' }), true);
});

test('screens and refusals are passed on; rubbish is not', () => {
  const s = up();
  s.now().say({ type: 'projOwns', owns: true, owned: ['wall'], kept: ['side'], why: "output 'side': its display is not connected" });
  s.now().say({ type: 'projOwns', owns: false, why: 'no projector output is enabled' });
  s.now().say({ type: 'owns', owns: false, why: 'output is off' }); s.now().say([1] as never); s.now().say(null as never);
  const e = s.events.filter(e => e.kind === 'screens'); assert.equal(e.length, 2); assert.deepEqual([(e[1] as any).open, (e[1] as any).refused], [[], []]); assert.deepEqual(e[0], { kind: 'screens', open: ['wall'], refused: ['side'], text: "output 'side': its display is not connected" });
  assert.match(s.texts('lamps').at(-1)!, /output is off/);
});

test('a failed frame, and no good one within 300 ms: replaced at once, also before the first picture', () => {
  const s = up(); s.now().draws = false; s.e.tick({ type: 'tick' }); s.now().print('artlux-engine: frame failed: x');
  s.clock.go(299); assert.equal(s.now().kills, 0); s.clock.go(1); assert.equal(s.now().kills, 1); s.clock.go(200); assert.equal(s.made.length, 2);
  // One bad frame alone is not a reason.
  s.now().hello(); s.e.tick({ type: 'tick' }); s.now().print('frame failed: y'); s.e.tick({ type: 'tick' }); s.clock.go(2000); assert.equal(s.made.length, 2);
  // It tells one failure in its life. A later one is silent; but a very large new picture is slow too, so it gets 1.5 s.
  s.now().draws = false; s.e.tick({ type: 'tick' }); s.clock.go(1499); assert.equal(s.made.length, 2); assert.equal(s.now().kills, 0); s.clock.go(401); assert.equal(s.made.length, 3);
  // Not healed by anybody: the pauses grow. Healed: they do not.
  for (const [healed, pauses] of [[false, [200, 400, 800]], [true, [200, 200, 200]]] as const) {
    const q = stage(), e = startEngine({ ...q.options, greet: () => [], on: x => x.kind === 'failed' && healed }), got: number[] = []; e.start(); q.next.with = f => { f.draws = false; };
    for (let i = 0; i < 3; i++) { q.now().hello(); q.now().draws = false; e.tick({ type: 'tick' }); q.now().print('frame failed: z'); q.clock.go(300); const t = q.clock.t, n = q.made.length; while (q.made.length === n) q.clock.go(100); got.push(q.clock.t - t); }
    assert.deepEqual(got, pauses);
  }
});

test('a line without end is dropped, and the next one is heard', () => {
  const s = up(), out = (t: string) => (s.now() as unknown as { out(d: Buffer): void }).out(Buffer.from(t)), n = s.events.length;
  setFlagsFromString('--expose-gc'); const gc = runInNewContext('gc') as () => void, heap = () => { gc(); return process.memoryUsage().heapUsed; }, before = heap();
  for (let i = 0; i < 40; i++) out('x'.repeat(1 << 20)); assert.ok(heap() - before < 10e6, 'kept'); out('{"type":"owns","owns":true}\n'); assert.equal(s.events.length, n);   // still the same line
  out(JSON.stringify({ type: 'owns', owns: true, why: 'x'.repeat(2 << 20) }) + '\n'); assert.equal(s.events.length, n);
  out('{"type":"owns","owns":true}\n'); assert.equal(s.events.length, n + 1);
});

test('the fingers on a screen: told as they are, and what is no number is left out', () => {
  const s = up();
  s.now().say({ type: 'fingers', id: 'wall', points: [[1, 0.25, 0.5], [2, 'x', 0], 7, [3, null, 1]], ups: [4, 'a'] }); s.now().say({ type: 'fingers', id: 5, points: [] }); s.now().say({ type: 'fingers', id: 'wall', points: Array.from({ length: 500 }, (_, i) => [i, 0, 0]) });
  const heard = s.events.filter(e => e.kind === 'fingers'); assert.equal(heard.length, 2); assert.deepEqual(heard[0], { kind: 'fingers', screen: 'wall', points: [{ id: 1, x: 0.25, y: 0.5 }], ups: [4], text: 'Fingers on a screen.' }); assert.equal(heard[1]!.points.length, 64);
});
