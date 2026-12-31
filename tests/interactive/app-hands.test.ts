// Hands on a wall at the door for sensors (main/hands.ts, hears.worker.ts): each comes once and goes once, however the sensor trembles and however late the window asks.
import '../../packages/ix-map/test/hook.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSocket } from 'node:dgram';
import { createHands, HAND_SLACK_M } from '../../src/interactive/main/hands.ts';
import { createEar } from '../../src/interactive/main/hears.worker.ts';
import { encodeTyped } from '../../src/interactive/main/osc.js';
import type { TrackingSnapshot } from '@artlux/ix-puck';
import type { HandsAt } from '../../src/interactive/preload/hears.ts';

/** Always the same tremble: ±40 mm, as a common sensor. */
const tremble = () => { let k = 7; return () => { k = (k * 48271) % 2147483647; return (k / 2147483647 - 0.5) * 0.08; }; };
type At = [number, number] | null;
/** The door asks every 16 ms; the sensor speaks every `frame` ms and says where each hand is. `dead`: from here on it says nothing. */
function play(where: (t: number) => At[], ms: number, o: { frame?: number; dead?: number; shake?: () => number } = {}) {
  const hands = createHands(1000), log: HandsAt[] = [], frame = o.frame ?? 40;
  let snap: TrackingSnapshot | null = null, heard = 0;
  for (let t = 0; t <= ms; t += 16) {
    const said = Math.floor(t / frame) * frame;
    if (said !== heard || t === 0) if (o.dead === undefined || said < o.dead) {
      heard = said;
      snap = { surfaces: [{ surface: 'MUR', scaleX: 6, scaleY: 3, blobs: where(said).flatMap((p, slot) => (p ? [{ slot, id: slot + 1, tx: p[0] + (o.shake?.() ?? 0), ty: p[1] + (o.shake?.() ?? 0), u: 0, v: 0, updatedAt: said }] : [])) }] };
    }
    hands.step(t, t - heard > 1200 ? null : snap, () => heard);
    log.push(...hands.take());
  }
  const downs = new Set(log.flatMap(m => m.hands.map(h => h.n))), ups = log.flatMap(m => m.ups);
  return { log, downs: downs.size, ups: ups.length, left: log.at(-1)?.hands.length ?? 0, places: log.flatMap(m => m.hands) };
}
const moved = (l: { x: number; y: number }[]) => Math.max(...l.map(p => Math.hypot(p.x - l[0]!.x, p.y - l[0]!.y)));

test('a tap: one hand that comes once, is lifted once, and has not moved although the sensor trembles', () => {
  for (const frame of [25, 40, 100]) {
    const r = play(t => [t >= 100 && t < 400 ? [1, 0.5] : null], 1200, { frame, shake: tremble() });
    assert.deepEqual([r.downs, r.ups, r.left], [1, 1, 0], `frame ${frame}`); assert.ok(moved(r.places) === 0, `frame ${frame}: ${moved(r.places)}`);
  }
});
test('one sight of a dot is no hand', () => { const r = play(t => [t === 200 ? [1, 0] : null], 800); assert.equal(r.log.length, 0); });
test('held for five seconds with trembling and gaps of 60 ms: one hand, at one place', () => {
  const r = play(t => [t >= 100 && t < 5000 && t % 400 !== 200 && t % 400 !== 220 ? [1, 0.5] : null], 6000, { frame: 20, shake: tremble() });
  assert.deepEqual([r.downs, r.ups, r.left], [1, 1, 0]); assert.ok(moved(r.places) <= HAND_SLACK_M + 0.02, String(moved(r.places)));
});
test('a swipe with trembling and gaps of 60 ms: one hand that goes the whole way', () => {
  const r = play(t => [t >= 100 && t < 1100 && !(t >= 500 && t < 560) ? [-1 + (t - 100) * 0.002, 0] : null], 2000, { frame: 20, shake: tremble() });
  assert.deepEqual([r.downs, r.ups, r.left], [1, 1, 0]); assert.ok(r.places.at(-1)!.x - r.places[0]!.x > 1.6, String(r.places.at(-1)!.x));
});
test('two hands side by side are two, and each ends once', () => {
  const r = play(t => [t < 600 ? [-0.3, 0] : null, t >= 200 && t < 900 ? [0.3, 0] : null], 1600, { shake: tremble() });
  assert.deepEqual([r.downs, r.ups, r.left], [2, 2, 0]);
});
test('the sensor goes while a hand presses: it is lost, not lifted', () => {
  const r = play(() => [[1, 0]], 3000, { dead: 500 });
  assert.deepEqual([r.downs, r.ups, r.left], [1, 0, 0]);
});

test('a tap while the window takes nothing is told when it asks again: its coming and its going', async () => {
  const port = await new Promise<number>(done => { const s = createSocket('udp4'); s.bind(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });
  const told: HandsAt[] = []; let words = 0;
  const ear = createEar({ place: { card: null, port }, ms: { tell: 20 } }, () => {}, undefined, undefined, (_, hands) => { words++; told.push(...hands ?? []); });
  const out = createSocket('udp4'), sleep = (ms: number) => new Promise(r => setTimeout(r, ms)), say = (id: number) => Promise.all([
    encodeTyped('/MUR/specs/Scalex', [{ t: 'f', v: 6 }]), encodeTyped('/MUR/specs/Scaley', [{ t: 'f', v: 3 }]), encodeTyped('/MUR/blobs/blob0/tx', [{ t: 'f', v: 1 }]), encodeTyped('/MUR/blobs/blob0/id', [{ t: 'i', v: id }])
  ].map(b => new Promise<void>(r => out.send(b, port, '127.0.0.1', () => r()))));
  try {
    for (let k = 0; k < 100 && !words; k++) { await say(0); await sleep(25); } assert.equal(words, 1, 'the window has not answered');
    for (let k = 0; k < 8; k++) { await say(5); await sleep(25); }
    for (let k = 0; k < 12; k++) { await say(0); await sleep(25); }
    assert.equal(words, 1); ear.got(); for (let k = 0; k < 100 && !told.length; k++) await sleep(25);
    assert.ok(told.some(m => m.hands.length === 1), JSON.stringify(told)); assert.equal(told.flatMap(m => m.ups).length, 1, JSON.stringify(told));
  } finally { out.close(); await ear.stop(); }
});
test('the door says that the sensor is there before it gives its first dots, so no window takes a hand away that holds still', async () => {
  const s = createSocket('udp4'), port = await new Promise<number>(ok => { const f = createSocket('udp4'); f.bind(0, '127.0.0.1', () => { const { port } = f.address(); f.close(() => ok(port)); }); }), log: string[] = [];
  // Slow words about the state, as in the app, where they come every 250 ms and the dots every 16.
  const ear = createEar({ place: { card: null, port }, ms: { tell: 60_000 } }, now => log.push(now.is), undefined, undefined, snap => { if (snap) log.push('dots'); ear.got(); }, async () => false);
  const say = setInterval(() => { for (const [a, v] of [['/MUR/specs/Scalex', 6], ['/MUR/specs/Scaley', 3], ['/MUR/blobs/blob0/id', 1], ['/MUR/blobs/blob0/tx', 1], ['/MUR/blobs/blob0/ty', 0.5]] as const) s.send(encodeTyped(a, [{ t: 'f', v }]), port, '127.0.0.1'); }, 20);
  try { for (let k = 0; k < 300 && !log.includes('dots'); k++) await new Promise(ok => setTimeout(ok, 10)); assert.deepEqual(log.slice(0, 2), ['there', 'dots']); } finally { clearInterval(say); await ear.stop(); s.close(); }
});
