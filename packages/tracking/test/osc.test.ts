// OSC 1.0 against bytes that were written by hand from the specification, not by our own encoder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodePacket, encodeMessage, encodeTyped } from '../src/osc.ts';
import { ingest, newBlobStore } from '../src/blobs.ts';
import type { OscMessage } from '../src/osc.ts';

const hex = (s: string) => Buffer.from(s.replace(/\s/g, ''), 'hex'), read = (b: Buffer) => { const l: OscMessage[] = []; decodePacket(b, l); return l; };
// The two examples at the end of the specification.
const OSC440 = hex('2f6f7363 696c6c61 746f722f 342f6672 65717565 6e637900 2c660000 43dc0000');
const FOO = hex('2f666f6f 00000000 2c696973 66660000 000003e8 ffffffff 68656c6c 6f000000 3f9df3b6 40b5b22d');

test('the examples of the specification, both ways', () => {
  assert.deepEqual(read(OSC440), [{ address: '/oscillator/4/frequency', args: [440] }]);
  assert.deepEqual(encodeTyped('/oscillator/4/frequency', [{ t: 'f', v: 440 }]), OSC440);
  const [m] = read(FOO); assert.equal(m!.address, '/foo'); assert.deepEqual(m!.args.slice(0, 3), [1000, -1, 'hello']); assert.ok(Math.abs((m!.args[3] as number) - 1.234) < 1e-6 && Math.abs((m!.args[4] as number) - 5.678) < 1e-6);
  assert.deepEqual(encodeTyped('/foo', [{ t: 'i', v: 1000 }, { t: 'i', v: -1 }, { t: 's', v: 'hello' }, { t: 'f', v: 1.234 }, { t: 'f', v: 5.678 }]), FOO);
});
test('what ArtLux Show sends, byte by byte, as before the encoder moved here', () => {
  assert.equal(encodeMessage('/a', [1, 0.5, 'xyz']).toString('hex'), '2f610000' + '2c696673' + '00000000' + '00000001' + '3f000000' + '78797a00');
  assert.equal(encodeTyped('/ab', [{ t: 'T' }, { t: 'F' }, { t: 'f', v: 1 }, { t: 'i', v: 3e9 }]).toString('hex'), '2f616200' + '2c544666' + '69000000' + '3f800000' + '7fffffff');
});
test('a bundle is taken apart; one that is cut or lies about its size gives what is whole', () => {
  const size = (n: number) => { const b = Buffer.alloc(4); b.writeInt32BE(n); return b; }, head = Buffer.concat([Buffer.from('#bundle\0'), Buffer.alloc(8)]), two = Buffer.concat([head, size(OSC440.length), OSC440, size(FOO.length), FOO]);
  assert.deepEqual(read(two).map(m => m.address), ['/oscillator/4/frequency', '/foo']); assert.equal(read(Buffer.concat([head, size(two.length), two])).length, 2);
  assert.equal(read(two.subarray(0, two.length - 5)).length, 1); assert.deepEqual(read(Buffer.concat([head, size(-4), FOO])), []); assert.deepEqual(read(Buffer.concat([head, size(1e9), FOO])), []);
});
test('garbage never throws', () => {
  let seed = 1; const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648) >> 8 & 255;
  for (let i = 0; i < 5000; i++) { const from = i % 3 ? Buffer.from([OSC440, FOO][i % 2]!) : Buffer.alloc(i % 90); for (let k = 0; k < 1 + i % 9; k++) if (from.length) from[(next() * 7 + k) % from.length] = next(); read(from.subarray(0, i % (from.length + 1))); }
  let deep = FOO; for (let i = 0; i < 3000; i++) { const h = Buffer.alloc(20); h.write('#bundle\0'); h.writeInt32BE(deep.length, 16); deep = Buffer.concat([h, deep]); } read(deep);
});
test('a blob with a length below zero does not lead back: one packet must not be read ten thousand times', () => {
  const pad = (t: string) => { const b = Buffer.alloc(Math.floor(t.length / 4 + 1) * 4); b.write(t); return b; }, text = pad('x'.repeat(39_000)), back = Buffer.alloc(4); back.writeInt32BE(-(text.length + 4));
  const l: OscMessage[] = []; decodePacket(Buffer.concat([pad('/a'), pad(`,${'sb'.repeat(10_000)}`), text, back]), l); assert.equal(l.length, 0);
});
test('limits for a sender that is not trusted: how deep, how many; without them as before', () => {
  const head = Buffer.concat([Buffer.from('#bundle\0'), Buffer.alloc(8)]), wrap = (b: Buffer) => { const n = Buffer.alloc(4); n.writeInt32BE(b.length); return Buffer.concat([head, n, b]); };
  const three = wrap(wrap(wrap(FOO))), at = (depth: number, messages: number, b = three) => { const l: OscMessage[] = []; decodePacket(b, l, { depth, messages }); return l.length; };
  assert.deepEqual([at(3, 9), at(2, 9), at(0, 9, FOO), at(3, 0), read(wrap(wrap(wrap(wrap(wrap(FOO)))))).length], [1, 0, 1, 0, 1]);
  const size = Buffer.alloc(4); size.writeInt32BE(FOO.length); assert.equal(at(1, 2, Buffer.concat([head, size, FOO, size, FOO, size, FOO])), 2);
});
test('limits of the store: no more surfaces and slots than allowed', () => {
  const s = newBlobStore(), limits = { surfaces: 2, slots: 4 };
  for (const [a, v] of [['/A/blobs/blob0/id', 1], ['/B/specs/Scalex', 2], ['/C/specs/Scalex', 2], ['/C/blobs/blob0/id', 1], ['/A/blobs/blob4/id', 1], ['/D/blobs/blob9/id', 1]] as const) assert.equal(ingest(s, a, v, 0, limits), true, a);
  assert.deepEqual([[...s.keys()], [...s.get('A')!.blobs.keys()]], [['A', 'B'], [0]]);
  ingest(s, '/C/specs/Scalex', 2, 0); ingest(s, '/A/blobs/blob400/id', 1, 0); assert.deepEqual([s.size, s.get('A')!.blobs.size], [3, 2]);
});
test('a blob that leads far in front of the packet does not hold the app for seconds', () => {
  const pad = (t: string) => { const b = Buffer.alloc(Math.floor(t.length / 4 + 1) * 4); b.write(t); return b; }, back = Buffer.alloc(4); back.writeInt32BE(-2147483000);
  const p = Buffer.concat([pad('/a'), pad(',bs'), back]), from = performance.now(); read(p); assert.ok(performance.now() - from < 500);
});
