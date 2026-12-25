// The hand-written signatures (show.d.ts) against what really stands in ArtLux Show, and its QR code against a reader of our own.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hm, parseHM, parseYMD, repeatOf, toSvg, ymd } from '../src/show.js';

test('the hours', () => {
  assert.equal(parseHM('9:05'), 545); assert.equal(parseHM('24:00'), null); assert.deepEqual(parseYMD('2026-06-20'), [2026, 5, 20]); assert.equal(parseYMD('x'), null);
  assert.equal(repeatOf({ time: '09:00', days: [1] }), 'weekly'); assert.equal(repeatOf({ time: '09:00' }), 'daily'); const d = new Date(2026, 5, 20, 7, 3); assert.equal(`${ymd(d)} ${hm(d)}`, '2026-06-20 07:03');
});
test('the QR code holds the address and the PIN', () => {
  const text = 'http://192.168.0.10:8789/#pin=0412', svg = toSvg(text), dim = Number(/viewBox="0 0 (\d+)/.exec(svg)![1]), size = dim - 8, on = new Set([...svg.matchAll(/M(\d+) (\d+)h1/g)].map(m => `${+m[1]! - 4},${+m[2]! - 4}`));
  // Version 3, level M: one block of 44 bytes, so they stand one after the other.
  assert.equal(size, 29); const is = (x: number, y: number) => on.has(`${x},${y}`), near = (x: number, y: number, cx: number, cy: number, r: number) => Math.abs(x - cx) <= r && Math.abs(y - cy) <= r;
  const fixed = (x: number, y: number) => x === 6 || y === 6 || (x < 9 && y < 9) || (x >= size - 8 && y < 9) || (x < 9 && y >= size - 8) || near(x, y, 22, 22, 2);
  let format = 0; for (let i = 0; i <= 5; i++) format |= Number(is(8, i)) << i; format |= Number(is(8, 7)) << 6 | Number(is(8, 8)) << 7 | Number(is(7, 8)) << 8; for (let i = 9; i < 15; i++) format |= Number(is(14 - i, 8)) << i;
  const mask = ((format ^ 0x5412) >> 10) & 7, m = [(x: number, y: number) => (x + y) % 2, (_: number, y: number) => y % 2, (x: number) => x % 3, (x: number, y: number) => (x + y) % 3, (x: number, y: number) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x: number, y: number) => x * y % 2 + x * y % 3, (x: number, y: number) => (x * y % 2 + x * y % 3) % 2, (x: number, y: number) => ((x + y) % 2 + x * y % 3) % 2][mask]!;
  const bits: number[] = []; for (let r = size - 1, up = true; r >= 1; r -= 2, up = !up) { if (r === 6) r = 5; for (let v = 0; v < size; v++) for (const x of [r, r - 1]) { const y = up ? size - 1 - v : v; if (!fixed(x, y)) bits.push(Number(is(x, y)) ^ Number(m(x, y) === 0)); } }
  const byte = (at: number, n = 8) => bits.slice(at, at + n).reduce((a, b) => a * 2 + b, 0); assert.equal(byte(0, 4), 4); const n = byte(4); assert.equal(Buffer.from(Array.from({ length: n }, (_, i) => byte(12 + i * 8))).toString(), text);
});
