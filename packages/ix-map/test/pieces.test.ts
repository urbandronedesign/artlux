import './hook.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Mapping } from '@artlux/ix-contracts';
import type * as M from '../src/mapping.ts';
import type * as P from '../src/pieces.ts';
// With the edits of a project: tests/interactive/map-pieces.test.ts.
const { flat, onProjector, setEdge, toCurve, movePoint } = await import('../src/mapping.ts') as typeof M;
const { addPiece, addShape, addSpot, asMapping, hidePiece, keepInside, moveSpot, onPicture, orderPiece, pieceAt, piecesOf, removePiece, removeSpot, setPiece, shapeLine, shift } = await import('../src/pieces.ts') as typeof P;

const bent: Mapping = setEdge({ cornerPin: { tl: [0.1, 0.1], tr: [0.6, 0.05], br: [0.65, 0.9], bl: [0.05, 0.8] }, gamma: 1.4 }, 'left', 0.2);

test('order, eye, and the shape of one alone', () => {
  let o: P.Lay = { mapping: bent }; o = addPiece(o)!; o = addPiece(o)!; assert.deepEqual(piecesOf(o).map(p => p.name), ['Picture', 'Picture 2', 'Picture 3']);
  assert.deepEqual(piecesOf(orderPiece(o, 'Picture', 0)).map(p => p.name), ['Picture 2', 'Picture 3', 'Picture']); assert.deepEqual(piecesOf(orderPiece(o, 'Picture 3', 9)).map(p => p.name), ['Picture 3', 'Picture', 'Picture 2']);
  const shut = hidePiece(o, 'Picture 2'); assert.equal(piecesOf(shut)[1]!.hidden, true); assert.deepEqual(hidePiece(shut, 'Picture 2'), { mapping: o.mapping, pieces: o.pieces });
  const m = setPiece(o, 'Picture 3', { ...asMapping(o, 'Picture 3'), gamma: 2 }); assert.equal(m.mapping!.gamma, 2); assert.equal(asMapping(m, 'Picture').gamma, 2, 'gamma is that of the machine');
  const last = removePiece(removePiece(hidePiece(o, 'Picture'), 'Picture 2')!, 'Picture 3')!; assert.ok(last.pieces?.[0]!.hidden, 'a hidden one is not lit because it is alone'); assert.equal(removePiece({}, 'Picture'), null);
  for (let i = 0; i < 13; i++) o = addPiece(o)!; assert.equal(addPiece(o), null); assert.equal(new Set(piecesOf(o).map(p => p.name)).size, 16);
});
test('a place on the wall and back, for corners and for a curve; the one in front is taken', () => {
  for (const m of [bent, movePoint(toCurve(bent), 5, [0.3, 0.45])]) { const there = onProjector(m), back = onPicture(m); for (const u of [0.02, 0.3, 0.77, 0.98]) for (const v of [0.05, 0.5, 0.96]) { const q = back(...there(u, v)); assert.ok(q && Math.hypot(q[0] - u, q[1] - v) < 0.004, `${u} ${v} ${q}`); } assert.equal(back(0.99, 0.99), null); assert.ok(back(0.99, 0.99, true)); }
  assert.equal(onPicture({ cornerPin: { tl: [0, 0], tr: [0.5, 0], br: [1, 0], bl: [0.2, 0] } })(0.5, 0), null);
  const o = addPiece({ mapping: bent })!; assert.equal(pieceAt(o, [0.5, 0.5]), 'Picture 2'); assert.equal(pieceAt(o, [0.2, 0.2]), 'Picture'); assert.equal(pieceAt(o, [0.95, 0.95]), null); assert.equal(pieceAt(hidePiece(o, 'Picture 2'), [0.5, 0.5]), 'Picture');
});
test('moved as a whole it keeps its shape, also at the edge', () => { const m = shift(bent, [5, 0]); assert.equal(Math.max(...Object.values(m.cornerPin).map(p => p[0])), 1); assert.ok(Math.abs(m.cornerPin.tr[0] - m.cornerPin.tl[0] - 0.5) < 1e-12); assert.equal(shift(flat(), [0.1, 0.1]).cornerPin.tl[0], 0); assert.equal(shift(bent, [NaN, 0]), bent); });
test('a mask: only shapes of three points and more; the first one says what it is', () => {
  let m = addShape(flat(), [[0.2, 0.2], [0.8, 0.2], [2, 0.8]]); assert.deepEqual(m.projMask, { polys: [[[0.2, 0.2], [0.8, 0.2], [1, 0.8]]], keep: true }); m = moveSpot(m, 0, 1, [0.7, 0.1]); assert.deepEqual(m.projMask!.polys[0]![1], [0.7, 0.1]); assert.equal(moveSpot(m, 0, 1, [NaN, 0]), m);
  const cut = keepInside(m, false); assert.ok(!('keep' in cut.projMask!)); assert.ok(!('keep' in addShape(cut, [[0, 0], [1, 0], [0, 1]]).projMask!), 'the second one follows the first'); assert.ok(!('keep' in addShape(flat(), [[0, 0], [1, 0], [0, 1]], false).projMask!));
  m = addSpot(m, 0, [0.1, 0.9]); assert.equal(m.projMask!.polys[0]!.length, 4); assert.equal(addSpot(m, 7, [0, 0]).projMask!.polys.length, 1); m = removeSpot(m, 0, 0); assert.equal(m.projMask!.polys[0]!.length, 3); assert.ok(!removeSpot(m, 0, 0).projMask); assert.ok(!addShape(flat(), [[0, 0], [1, 1]]).projMask);
  const bend = onProjector(bent), line = shapeLine(bent, [[0, 0], [1, 0], [1, 1]]); assert.deepEqual(line, [bend(0, 0), bend(1, 0), bend(1, 1)]); assert.equal(shapeLine(toCurve(bent), [[0, 0], [1, 0], [1, 1]]).length, 36);
});
