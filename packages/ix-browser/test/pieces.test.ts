// What a projector is asked for, and the masks. The words are those of pieces.rs: the author reads them.
import './hook.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
const { read } = await import('../src/pieces.ts'), { coverage, sizeOn } = await import('../src/mask.ts');

const on = (pieces: unknown[], more = {}) => read({ pieces, ...more }, s => s === 's')!, p = (id: string, more = {}) => ({ id, surfaceId: 's', ...more });
test('what is wrong is left out and said, the others go on', () => {
  const r = on([p('a'), {}, p('a'), p('no', { surfaceId: 'x' }), p('net', { warp: { points: [] } }), p('nan', { cornerPin: { tl: [null, 0] } }), p('four', { crop: [1] }), p('empty', { crop: [0, 0, 0, 1] }), p('out', { crop: [0.5, 0, 0.6, 1] }), p('hair', { crop: [0.4, 0, 0.6000000001, 1] }), p('mask', { mask: { polys: Array(33).fill([]) } }), p('points', { mask: { polys: [Array(257).fill([0, 0])] } })]);
  assert.deepEqual(r.why, { '#2': 'it has no name', a: 'another one has the same name', no: 'its surface is not in the document', net: 'its curve does not have 16 points', nan: 'one of its numbers is not a number', four: 'its part of the picture is not four numbers', empty: 'its part of the picture is empty', out: 'its part of the picture lies outside of it',
    mask: 'its mask has 33 shapes, more than 32', points: 'a shape of its mask has 257 points, more than 256' });
  assert.deepEqual(r.pieces!.map(x => x.id), ['a', 'hair', 'mask', 'points']);
});
test('sixteen at most, those in front stay; a calibration file is said', () => {
  const r = on(Array.from({ length: 18 }, (_, i) => p(`p${i}`)), { baked: {} });
  assert.deepEqual([r.pieces!.length, r.pieces![0]!.id, Object.keys(r.why)], [16, 'p2', ['p0', 'p1', '']]);
});
test('the mask of a single picture; no shape is no mask', () => {
  const one = (projMask: unknown) => read({ output: { projMask } }, () => true);
  assert.equal(one(null), null); assert.equal(one({ polys: [[[0, 0], [1, 1]]], keep: true })!.mask, null);
  assert.deepEqual(one({ polys: [[[0, 0], [1, 1], ['x', 0]]] })!.why, { mask: 'one of its numbers is not a number' });
  assert.equal(one({ polys: [[[0, 0], [1, 0], [1, 1]]], keep: true })!.mask!.polys.length, 1);
});
test('a mask: its edges, one area of two that touch, even-odd where a shape crosses itself', () => {
  const box = (a: number, b: number, c: number, d: number): [number, number][] => [[a, b], [c, b], [c, d], [a, d]], at = (m: Uint8Array, w: number, x: number, y: number) => m[y * w + x];
  const m = coverage({ polys: [box(0.25, 0.25, 0.75, 0.75)], keep: true }, 8, 8); assert.deepEqual([at(m, 8, 2, 2), at(m, 8, 5, 5), at(m, 8, 1, 2), at(m, 8, 6, 6)], [255, 255, 0, 0]);
  assert.deepEqual([...coverage({ polys: [box(0.25, 0.25, 0.75, 0.75)], keep: false }, 8, 8)], [...m].map(v => 255 - v));
  assert.equal(at(coverage({ polys: [box(0, 0, 0.3125, 1)], keep: true }, 8, 8), 8, 2, 4), 128, 'half of a point');
  const seam = coverage({ polys: [box(0, 0, 0.55, 1), box(0.55, 0, 1, 1)], keep: true }, 8, 8); assert.ok(seam.every(v => v === 255));
  const star = coverage({ polys: [[...box(0, 0, 1, 1), [0, 0], ...box(0.25, 0.25, 0.75, 0.75), [0.25, 0.25]]], keep: true }, 8, 8); assert.deepEqual([at(star, 8, 4, 4), at(star, 8, 0, 4)], [0, 255]);
});
test('a mask has about one point for each pixel, in steps of 64, and never more than the projector', () => {
  const unit = { tl: [0, 0], tr: [1, 0], br: [1, 1], bl: [0, 1] } as const, pin = (k: number) => Object.fromEntries(Object.entries(unit).map(([n, [x, y]]) => [n, [x * k, y * k]])) as never;
  assert.deepEqual([sizeOn(pin(1), null, 1920, 1080), sizeOn(pin(0.1), null, 1920, 1080), sizeOn(pin(9), null, 1920, 1080)], [[1920, 1088], [192, 128], [1920, 1920]]);
});
