import './hook.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Mapping, Piece } from '@artlux/ix-contracts';
import { inputOf, inputsOf } from '@artlux/ix-contracts';
import type * as M from '../src/mapping.ts';
import type * as P from '../src/pieces.ts';
import type * as C from '../src/cut.ts';
// With the edits of a project: tests/interactive/map-cut.test.ts.
const { flat, movePoint, onProjector, setEdge, toCurve } = await import('../src/mapping.ts') as typeof M;
const { addPiece, addShape, asMapping, hidePiece, piecesOf, removePiece, renamePiece, setPiece } = await import('../src/pieces.ts') as typeof P;
const { afterSplit, bendOf, cutFrom, drawn, duplicate, fit, flip, gridParts, layBack, newSlice, partOf, pullPart, putSlice, setInput, setPart, setPicture, slicesAt, split, spread, turn, unplaced } = await import('../src/cut.ts') as typeof C;

const FULL = { width: 1920, height: 1080 }, bent: Mapping = setEdge({ cornerPin: { tl: [0.1, 0.1], tr: [0.6, 0.05], br: [0.65, 0.9], bl: [0.05, 0.8] }, gamma: 1.4 }, 'left', 0.2), curved = movePoint(movePoint(toCurve(bent), 5, [0.3, 0.45]), 14, [0.5, 1]);
const same = (a: readonly number[], b: readonly number[], what = '', by = 1e-9) => assert.ok(a.length === b.length && a.every((v, i) => Math.abs(v - b[i]!) < by), `${what}: ${a} is not ${b}`);
/** Where a place of the whole picture lands through each slice that has it. */
const lands = (p: Piece, u: number, v: number) => { const [x, y, w, h] = partOf(p), a = (u - x) / w, b = (v - y) / h; return a >= 0 && a <= 1 && b >= 0 && b <= 1 ? onProjector(p as Mapping)(a, b) : null; };

test('a split moves no light: straight, cornered, curved, and split again', () => {
  for (const [what, m] of [['straight', flat()], ['corners', bent], ['curve', curved]] as const) {
    let o: P.Lay = split({ mapping: m }, 'Picture', { columns: 3, rows: 2, overlap: 0.1 }, FULL)!; assert.equal(o.pieces!.length, 6); o = split(o, 'Slice 2', { columns: 2, rows: 2, overlap: 0 }, FULL)!; assert.equal(o.pieces!.length, 9); assert.deepEqual(inputsOf(o.pieces!), ['Picture']); assert.equal(new Set(o.pieces!.map(p => p.name)).size, 9);
    let hit = 0; for (let u = 0.013; u < 1; u += 0.09) for (let v = 0.017; v < 1; v += 0.11) { let here = 0; for (const p of o.pieces!) { const q = lands(p, u, v); if (q) { here++; hit++; same(q, onProjector(m)(u, v), what, 1e-9); } } assert.ok(here, `${what}: ${u} ${v} is dark`); } assert.ok(hit > 90);
    assert.equal(o.mapping?.gamma, m.gamma, 'the light of the machine stays');
  }
});
test('split: whole pixels, no gap, the overlap is of one slice, 16 at most', () => {
  const p = gridParts({ columns: 7, rows: 1, overlap: 0 }, FULL); for (const [i, [x, , w]] of p.entries()) { same([x * 1920], [Math.round(x * 1920)], 'edge', 1e-6); same([x + w], [p[i + 1]?.[0] ?? 1], 'next'); }
  const [a, b] = gridParts({ columns: 2, rows: 1, overlap: 0.1 }, { width: 1900, height: 1080 }) as [C.Part, C.Part]; same([a[2], b[0]], [1000 / 1900, 900 / 1900]);
  assert.ok(split({}, 'Picture', { columns: 4, rows: 4, overlap: 0 }, FULL)); assert.equal(split({}, 'Picture', { columns: 17, rows: 1, overlap: 0 }, FULL), null); assert.equal(split({}, 'Picture', { columns: 1, rows: 1, overlap: 0 }, FULL), null); const two = addPiece({})!; assert.equal(afterSplit(two, { columns: 4, rows: 4, overlap: 0 }), 17); assert.equal(split(two, 'Picture', { columns: 4, rows: 4, overlap: 0 }, FULL), null);
  assert.deepEqual(split(split({}, 'Picture', { columns: 2, rows: 1, overlap: 0 }, FULL)!, 'Slice 1', { columns: 2, rows: 1, overlap: 0 }, FULL)!.pieces!.map(p => p.name).sort(), ['Slice 1', 'Slice 2', 'Slice 3'], 'the name that is free is used again');
});
test('soft edges stay at the outer sides, as wide as before; a mask is cut along', () => {
  const m = setEdge(setEdge(flat(), 'left', 0.2), 'bottom', 0.3), [l, r] = [...split({ mapping: m }, 'Picture', { columns: 2, rows: 1, overlap: 0 }, FULL)!.pieces!].reverse() as [Piece, Piece];
  same([l.softEdge!.left, l.softEdge!.right, l.softEdge!.bottom], [0.4, 0, 0.3]); same([r.softEdge!.left, r.softEdge!.bottom], [0, 0.3]);
  // Only inside the left half, and only its upper part: the right slices get no light, the lower left one either.
  const masked = split({ mapping: addShape(flat(), [[0.1, 0.1], [0.4, 0.1], [0.4, 0.4], [0.1, 0.4]]) }, 'Picture', { columns: 2, rows: 2, overlap: 0 }, FULL)!.pieces!, lit = masked.filter(p => !p.hidden); assert.equal(lit.length, 1); lit[0]!.projMask!.polys[0]!.forEach((q, i) => same(q, [[0.2, 0.2], [0.8, 0.2], [0.8, 0.8], [0.2, 0.8]][i]!, 'mask'));
  const across = split({ mapping: addShape(flat(), [[0.25, 0.25], [0.75, 0.25], [0.75, 0.75], [0.25, 0.75]], false) }, 'Picture', { columns: 2, rows: 1, overlap: 0 }, FULL)!.pieces!; for (const p of across) { const xs = p.projMask!.polys[0]!.map(q => q[0]); same([Math.max(...xs) - Math.min(...xs)], [0.5]); assert.ok(!p.projMask!.keep && !p.hidden); }
  assert.ok(!cutFrom({ name: 'Picture', ...addShape(flat(), [[0, 0], [1, 0], [1, 1], [0, 1]]) } as Piece, [0, 0, 0.5, 1], 'x').projMask, 'a mask that takes nothing away is none');
});
test('the first slice takes the place of the picture, the next lie beside it; the last one gives it back', () => {
  const n = newSlice({ mapping: bent }, 'Picture', [0.2, 0.2, 0.4, 0.5])!; assert.equal(n.instead, 'Picture'); let o: P.Lay = putSlice({ mapping: bent }, n.slice, n.instead); assert.deepEqual(o.pieces!.map(p => [p.name, inputOf(p)]), [['Slice 1', 'Picture']]); same(o.pieces![0]!.cornerPin.tl, onProjector(bent)(0.2, 0.2));
  const next = newSlice(o, 'Picture', [0.7, 0.1, 0.2, 0.2])!; assert.ok(!next.instead); o = putSlice(o, next.slice); assert.deepEqual(o.pieces!.map(p => p.name), ['Slice 1', 'Slice 2']); same(o.pieces![1]!.cornerPin.br, [0.9, 0.3]);
  const back = removePiece(removePiece(o, 'Slice 1')!, 'Slice 2')!; assert.ok(!back.pieces); assert.deepEqual(back.mapping, { ...flat(), gamma: 1.4 }); assert.equal(removePiece({}, 'Picture'), null);
  // It takes everything and is alone: plain, as before; while a hand holds it, it stays a slice.
  const one = putSlice({}, newSlice({}, 'Picture', [0, 0, 0.5, 1])!.slice, 'Picture'); assert.deepEqual(setPart(one, 'Slice 1', [0, 0, 1, 1]), {}); assert.equal(setPart(one, 'Slice 1', [0, 0, 1, 1], true).pieces!.length, 1); assert.ok(hidePiece(setPart(one, 'Slice 1', [0, 0, 1, 1], true), 'Slice 1').pieces);
  assert.equal(setPiece(o, 'Slice 2', { ...asMapping(o, 'Slice 2'), gamma: 2 }).pieces![1]!.part!.length, 4, 'a new shape keeps the part');
});
test('another part: it goes along until somebody has placed it', () => {
  let o: P.Lay = putSlice({}, newSlice({}, 'Picture', [0, 0, 0.5, 1])!.slice, 'Picture'); o = setPart(o, 'Slice 1', [0.25, 0, 0.5, 1]); assert.ok(unplaced(o.pieces![0]!)); same(o.pieces![0]!.cornerPin.tl, [0.25, 0]);
  o = setPiece(o, 'Slice 1', movePoint(asMapping(o, 'Slice 1'), 0, [0.3, 0.1])); const at = o.pieces![0]!.cornerPin; o = setPart(o, 'Slice 1', [0, 0, 0.2, 0.2]); assert.deepEqual(o.pieces![0]!.cornerPin, at); same(partOf(o.pieces![0]!), [0, 0, 0.2, 0.2]); same(fit([0.9, -1, 0.4, 0]), [0.6, 0, 0.4, 0.001]);
  assert.deepEqual(layBack(asMapping(o, 'Slice 1'), o.pieces![0]!).cornerPin.br, [0.2, 0.2]);
});
test('names: never that of a picture that another one reads; a wire goes along only with its own object', () => {
  let o: P.Lay = split({}, 'Picture', { columns: 2, rows: 1, overlap: 0 }, FULL)!; assert.equal(typeof renamePiece(o, 'Slice 1', 'Picture'), 'string'); assert.equal(typeof renamePiece(o, 'Slice 1', 'Slice 2'), 'string');
  const named = renamePiece(o, 'Slice 1', 'Door') as P.Change; assert.ok(!named.renamed); assert.deepEqual(inputsOf(named.pieces!), ['Picture']);
  o = addPiece({})!; const again = duplicate(o, 'Picture 2')!; assert.equal(again.name, 'Picture 2.1'); assert.equal(inputOf(again.pieces!.at(-1)!), 'Picture 2'); const read = renamePiece(again, 'Picture 2', 'Column') as P.Change; assert.ok(!read.renamed, 'others read it'); assert.deepEqual(inputsOf(read.pieces!), ['Picture', 'Picture 2']); assert.deepEqual((renamePiece(o, 'Picture 2', 'Column') as P.Change).renamed, ['Picture 2', 'Column']);
  const other = setInput(again, 'Picture 2', 'Picture'); assert.equal(other.name, 'Slice 1', 'its name is still a picture of another'); assert.deepEqual(inputsOf(other.pieces!), ['Picture', 'Picture 2']); assert.deepEqual(inputsOf(setInput(o, 'Picture 2', 'Picture').pieces!), ['Picture']);
  for (let i = 0; i < 14; i++) o = duplicate(o, 'Picture')!; assert.equal(duplicate(o, 'Picture'), null); assert.equal(newSlice(o, 'Picture 2', [0, 0, 0.5, 0.5], undefined, true), null);
});
test('turn and flip: four quarters, two flips; a straight one keeps its measures in pixels', () => {
  const m: Mapping = { cornerPin: { tl: [0.3, 0.4], tr: [0.5, 0.4], br: [0.5, 0.5], bl: [0.3, 0.5] } }, t = turn(m, FULL), at = onProjector(t); same(at(0, 0), [0.4 + 54 / 1920, 0.45 - 192 / 1080]); const px = (a: P.Lay | number[], b: number[]) => Math.hypot(((a as number[])[0]! - b[0]!) * 1920, ((a as number[])[1]! - b[1]!) * 1080); same([px(at(0, 0), at(1, 0)), px(at(0, 0), at(0, 1))], [384, 108], 'size', 1e-6);
  for (const s of [m, bent, curved]) { let q = s; for (let i = 0; i < 4; i++) q = turn(q, FULL); for (const across of [true, false]) { q = flip(flip(q, across), across); same(onProjector(flip(s, across))(0.2, 0.3), onProjector(s)(across ? 0.8 : 0.2, across ? 0.3 : 0.7)); } for (const [u, v] of [[0, 0], [0.3, 0.8], [1, 1]] as const) same(onProjector(q)(u, v), onProjector(s)(u, v)); }
  same(onProjector(turn(curved, FULL))(0.2, 0.3), onProjector(curved)(0.7, 0.2), 'curve'); same(onProjector(turn(flat(), FULL))(0, 0), [1, 0], 'no room: the shape stays');
});
test('the hand: lines catch, Alt is free, nothing leaves the picture', () => {
  const near: M.Spot = [0.01, 0.01], from: C.Part = [0.1, 0.1, 0.3, 0.3];
  same(pullPart(from, [0, 0], [0.105, 0.2], FULL, [], near).part, [0.205208333, 0.3, 0.3, 0.3], 'whole pixels', 1e-6); assert.deepEqual(pullPart(from, [0, 0], [-0.095, 0.245], FULL, [], near).lines, [0, 0.5]);
  const side = pullPart(from, [1, 0], [0.195, 0.3], FULL, [[0.6, 0, 0.2, 1]], near); same(side.part, [0.1, 0.1, 0.5, 0.3]); assert.deepEqual(side.lines, [0.6, null]); same(pullPart(from, [1, 0], [0.1951, 0], FULL, [[0.6, 0, 0.2, 1]]).part, [0.1, 0.1, 0.4951, 0.3]);
  same(pullPart(from, [-1, -1], [5, -5], FULL, [], near).part, [0.399, 0, 0.001, 0.4], 'thin', 1e-3); same(pullPart(from, [0, 0], [5, 5], FULL).part, [0.7, 0.7, 0.3, 0.3]);
  same(drawn([0.8, 0.9], [0.2, 0.505], FULL, [], near).part, [0.2, 0.5, 0.6, 0.4]); const d = drawn([1, 1], [2, 2], FULL).part; assert.ok(d[0] + d[2] <= 1 && d[2] > 0);
  const o = putSlice(putSlice({}, newSlice({}, 'Picture', [0.1, 0.1, 0.8, 0.8])!.slice, 'Picture'), { name: 'Slice 2', input: 'Picture', part: [0.3, 0.3, 0.2, 0.2], cornerPin: flat().cornerPin }); assert.deepEqual(slicesAt(o, 'Picture', [0.4, 0.4]).map(p => p.name), ['Slice 2', 'Slice 1']); assert.deepEqual(slicesAt(o, 'Picture', [0.05, 0.4]), []);
});
test('the size of the picture', () => { assert.deepEqual(setPicture({}, { width: 3840, height: 1080 }, FULL), { picture: { width: 3840, height: 1080 } }); assert.deepEqual(setPicture({ picture: { width: 3840, height: 1080 } }, FULL, FULL), {}); assert.deepEqual(setPicture({}, { width: 99999, height: 0 }, FULL).picture, { width: 8192, height: 16 }); const cut = split({ picture: { width: 3840, height: 1080 } }, 'Picture', { columns: 2, rows: 1, overlap: 0 }, { width: 3840, height: 1080 })!; assert.equal(cut.picture!.width, 3840); assert.ok(!removePiece(removePiece(cut, 'Slice 1')!, 'Slice 2')!.picture); });
test('spread: own pixels one for one, and where two meet, two fades are full light', () => {
  const screen = (mapping?: Mapping): M.Screen => ({ kind: 'screen', name: 'x', ...FULL, ...mapping && { mapping } }), beams = [screen(bent), screen(), screen()].map((output, i) => ({ id: `s${i}`, output, raster: FULL })), s = spread(beams, 0.1)!; assert.deepEqual(s.picture, { width: 1920 * 3 - 384, height: 1080 }); assert.ok(s.exact);
  const outs = s.edits.map(e => (e as { output: M.Screen }).output); outs.forEach((o, i) => { assert.deepEqual(o.picture, s.picture); same([partOf(o.pieces![0]!)[0] * s.picture.width, partOf(o.pieces![0]!)[2] * s.picture.width], [i * 1728, 1920], 'pixels', 1e-6); }); assert.deepEqual(outs[0]!.mapping, { ...flat(), gamma: 1.4 }, 'the light of the machine stays, its old shape goes');
  const share = (o: M.Screen, u: number) => { const p = o.pieces![0]!, [x, , w] = partOf(p), a = (u - x) / w, e = p.softEdge!; return a < 0 || a > 1 ? 0 : Math.min(1, e.left ? a / e.left : 1) * Math.min(1, e.right ? (1 - a) / e.right : 1); }; for (let u = 0.001; u < 1; u += 0.0037) same([outs.reduce((a, o) => a + share(o, u), 0)], [1], `light at ${u}`, 1e-9);
  assert.equal(spread(beams.slice(0, 1), 0.1), null); assert.ok(!spread([...beams, { ...beams[0]!, raster: { width: 1280, height: 720 } }], 0)!.exact); const wide = spread([...beams, ...beams].map(b => ({ ...b, raster: { width: 3840, height: 2160 } })), 0)!; assert.equal(wide.picture.width, 8192); assert.ok(!wide.exact); assert.ok(!(spread(beams, 0)!.edits[0] as { output: M.Screen }).output.pieces![0]!.softEdge);
});
test('a curve is cut exactly', () => { const r: C.Part = [0.23, 0.4, 0.31, 0.37], b = bendOf(curved, r); for (const [u, v] of [[0, 0], [0.37, 0.61], [1, 0.2]] as const) same(onProjector(b as Mapping)(u, v), onProjector(curved)(r[0] + u * r[2], r[1] + v * r[3]), 'curve', 1e-12); });
