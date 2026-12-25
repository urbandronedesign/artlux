// The bytes for the lamps, held to numbers reckoned from pack.rs by hand. The whole way, on the wire and beside the real engine, is test/same.mts.
import './hook.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Target } from '../src/show.js';
const { createLamps, layOver, table } = await import('../src/lamps.ts');
const { decodeFrame } = await import('../src/show.js');

const RGB = [0, 1, 2], lut = table(2.2);
const stage = () => {
  let t = 0; const sent: Target[][] = [], jobs: { at: number; f: () => void }[] = [];
  const lamps = createLamps({ push: f => { sent.push(decodeFrame(f.slice().buffer)); }, now: () => t, after: (ms, f) => { const j = { at: t + ms, f }; jobs.push(j); return () => { jobs.splice(jobs.indexOf(j), 1); }; } });
  return { lamps, sent, go(ms: number) { t += ms; for (const j of jobs.splice(0).filter(x => x.at <= t || (jobs.push(x), false))) j.f(); } };
};
const doc = (rev: number, fixtures: object[]) => ({ rev, gamma: 2.2, port: 7000, defaults: { protocol: 'artnet', ip: '127.0.0.1', broadcast: false }, controllers: [{ id: 'a', protocol: 'artnet', ip: '127.0.0.1' }, { id: 'b', protocol: 'sacn', ip: '127.0.0.2' }], fixtures });
const fix = (id: string, controllerId: string, universe: number, startAddress: number, more = {}) => ({ id, controllerId, universe, startAddress, ledCount: 1, ...more });

test('the bytes of the hand go out as they are, in the order of the boxes, and spill into the next universe', () => {
  const { lamps, sent } = stage();
  lamps.doc(doc(1, [fix('x', 'b', 3, 511), fix('y', 'a', 0, 1), fix('z', 'b', 5, 1)]));
  lamps.tick(1, { x: [1, 2, 3], y: [9] }, {});
  const [b, a] = sent[0]!;
  assert.deepEqual([b!.ip, b!.protocol, b!.port, b!.priority, a!.ip], ['127.0.0.2', 'sacn', 7000, 100, '127.0.0.1']);
  assert.deepEqual([[...b!.universes[3] as number[]].slice(510), [...b!.universes[4] as number[]].slice(0, 2), Object.keys(b!.universes)], [[1, 2], [3, 0], ['3', '4']], 'a light without bytes makes no universe');
});
test('a picture is laid over the colour after its gamma, in the order of the lamp', () => {
  assert.deepEqual(layOver([10, 20, 30], [255, 128, 0, 255], RGB, lut, 1), [255, 56, 0]);
  assert.deepEqual(layOver([10, 20, 30], [255, 128, 0, 255], [1, 0, 2], lut, 1), [56, 255, 0]);
  assert.deepEqual(layOver([10, 20, 30], [0, 0, 0, 0], RGB, lut, 1), [10, 20, 30], 'no picture here');
  // Half seen: 64 of 128 is 128 of 255 of the picture itself, and half of the light.
  assert.deepEqual(layOver([200, 0, 0], [64, 0, 0, 128], RGB, lut, 1), [Math.floor(200 * (1 - 128 / 255) + lut[128]! * 128 / 255 + 0.5), 0, 0]);
  assert.deepEqual(layOver([1, 2, 3, 4, 5, 6], [255, 255, 255, 255], RGB, lut, 1), [255, 255, 255, 4, 5, 6], 'no picture for the second lamp');
});
test('picture and colour of one frame, never of two', () => {
  const { lamps, sent } = stage(), last = () => [...sent.at(-1)![0]!.universes[0] as number[]].slice(0, 3);
  lamps.doc(doc(1, [fix('x', 'a', 0, 1, { surfaceId: 's' })]));
  lamps.tick(1, { x: [100, 0, 0] }, { x: 0.5 }); assert.equal(sent.length, 0, 'nothing is known of the picture yet');
  lamps.tick(2, { x: [0, 0, 0] }, { x: 0.5 }); lamps.leds(1, 1, { x: [0, 0, 255, 255] }); assert.deepEqual(last(), [50, 0, 128], 'frame 1');
  lamps.leds(1, 2, { x: [0, 0, 255, 255] }); assert.equal(sent.length, 1, 'once for each frame'); lamps.tick(null, { x: [0, 0, 0] }, { x: 0.5 }); assert.deepEqual(last(), [0, 0, 128], 'frame 2');
  lamps.leds(7, 2, { x: [255, 255, 255, 255] }); assert.deepEqual(last(), [0, 0, 128], 'of another document');
  // The next document reads it again: until its first picture comes the lamp keeps what it had.
  lamps.doc(doc(2, [fix('x', 'a', 0, 1, { surfaceId: 's' })])); lamps.tick(3, { x: [9, 9, 9] }, { x: 1 }); assert.deepEqual(last(), [0, 0, 128]);
  // And one that reads nothing any more has its colour at once: this is how lamps go dark.
  lamps.doc(doc(3, [fix('x', 'a', 0, 1)])); lamps.tick(4, { x: [0, 0, 0] }, {}); assert.deepEqual(last(), [0, 0, 0]);
});
test('a box gets one packet for each frame, also when the page is slow or hangs', () => {
  const { lamps, sent, go } = stage(), px = (v: number) => ({ x: [v, v, v, 255] });
  lamps.doc(doc(1, [fix('x', 'a', 0, 1, { surfaceId: 's' })])); const tick = (n: number) => lamps.tick(n, { x: [n, n, n] }, { x: 0 + 1 });
  tick(1); lamps.leds(1, 1, px(255)); assert.equal(sent.length, 1);
  for (let n = 2; n < 6; n++) { tick(n); assert.equal(sent.length, n - 1, 'it waits for its picture'); lamps.leds(1, n, px(255)); assert.equal(sent.length, n); }
  // Each picture comes one frame late: the frame before goes when the next is there.
  tick(6); for (let n = 7; n < 12; n++) { tick(n); lamps.leds(1, n - 1, px(255)); } assert.ok(sent.length >= 10 && sent.length <= 11, `${sent.length}`);
  // It hangs: the lamps go on.
  const was = sent.length; tick(12); go(60); assert.ok(sent.length > was);
});
test('when no picture ever comes, the lamps get their colours after half a second', () => {
  const { lamps, sent, go } = stage();
  lamps.doc(doc(1, [fix('x', 'a', 0, 1, { surfaceId: 's' }), fix('y', 'a', 0, 4)]));
  lamps.tick(1, { x: [1, 1, 1], y: [2, 2, 2] }, { x: 1 }); assert.equal(sent.length, 0);
  go(500); assert.deepEqual([...sent[0]![0]!.universes[0] as number[]].slice(0, 6), [1, 1, 1, 2, 2, 2]);
});
