// Slices of any shape: their points, their halves, and what stays where on the wall. Run by `npm run ix map`.
import './hook.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Mapping, Piece } from '@artlux/ix-contracts';
import type { Spot } from '../src/mapping.ts';
const { across, added, areaOf, boxOf, clean, crossing, dropped, ellipse, free, half, handles, holed, insideOf, MOST_SPOTS, ofBox, places, pulled, shapeOf, sides, uncross, wrongForm } = await import('../src/forms.ts');
const { anchors, boxed, cutAlong, formOf, newForm: drawn, onWall, pointed: points, pullForm, toOwnCorners, toOwnCurve, wallGrips, withForm } = await import('../src/custom.ts');
const { duplicate, newSlice, partOf, putSlice, slicesAt, split, withPart } = await import('../src/cut.ts');
const { onProjector } = await import('../src/mapping.ts');
const { asMapping, pieceAt, piecesOf, setPiece } = await import('../src/pieces.ts');

const SIZE = { width: 1920, height: 1080 }, near = (a: Spot, b: Spot, by = 1e-6, text = '') => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) <= by, `${text} ${a} is not ${b}`);
const five: Spot[] = [[0.2, 0.3], [0.45, 0.15], [0.7, 0.35], [0.6, 0.8], [0.25, 0.7]], L: Spot[] = [[0.1, 0.1], [0.5, 0.1], [0.5, 0.4], [0.3, 0.4], [0.3, 0.8], [0.1, 0.8]];
const pin = (a: Spot, b: Spot, c: Spot, d: Spot) => ({ tl: a, tr: b, br: c, bl: d }), slant = pin([0.1, 0.05], [0.8, 0.2], [0.9, 0.95], [0.05, 0.7]);
const net = (f: (u: number, v: number) => Spot) => ({ points: Array.from({ length: 16 }, (_, k) => f(k % 4 / 3, Math.floor(k / 4) / 3)) }), round = net((u, v) => [0.1 + 0.8 * u, 0.15 + 0.6 * v + 0.12 * Math.sin(u * Math.PI)]);
/** Where a place of the PICTURE lies on the wall, through a slice. */
const wall = (p: Piece, q: Spot): Spot => { const [x, y, w, h] = partOf(p); return onProjector(p as Mapping)((q[0] - x) / w, (q[1] - y) / h); };
const good = <T,>(x: T | string): T => { assert.ok(typeof x !== 'string', String(x)); return x; }, newForm = (...a: Parameters<typeof drawn>) => good(drawn(...a) ?? 'null') as { slice: Piece; instead?: string }, pointed = (p: Piece) => good(points(p)) as Piece;
const made = (form: Spot[], lay = {}) => { const n = newForm(lay, 'Picture', form)!; return n.slice; };

test('a drawn shape is a slice that every version reads: the box around it, and a mask that keeps the inside', () => {
  const p = made(five), s = shapeOf(p)!; near(p.part!.slice(0, 2) as Spot, [0.2, 0.15]); assert.ok(p.projMask!.keep); assert.deepEqual(boxOf(s).map(v => +v.toFixed(6)), [0, 0, 1, 1]); formOf(p).forEach((q, i) => near(q, five[i]!, 1e-6)); five.forEach(q => near(wall(p, q), q, 1e-6, 'it lies where it lay'));
  assert.equal(shapeOf({ projMask: { polys: [s] } }), null, 'a mask that cuts is no shape'); assert.equal(shapeOf({ projMask: { polys: [s, s], keep: true } }), null); assert.equal(shapeOf({ projMask: { polys: [[[0.1, 0], [1, 0], [1, 1]]], keep: true } }), null, 'an older mask stays a mask');
  assert.deepEqual(boxed(p).projMask, undefined); assert.deepEqual(formOf(pointed(newSlice({}, 'Picture', [0.1, 0.2, 0.3, 0.4])!.slice)).map(q => q.map(v => +v.toFixed(9))), [[0.1, 0.2], [0.4, 0.2], [0.4, 0.6], [0.1, 0.6]]);
});
test('a point moved, added, removed: the box follows, and what is inside stays where it is on the wall', () => {
  for (const [bend, by] of [[{ cornerPin: slant }, 1e-6], [{ cornerPin: slant, warp: round }, 1e-6]] as const) {
    const p: Piece = { ...made(five), ...bend }, inner: Spot[] = [[0.4, 0.4], [0.5, 0.6], [0.35, 0.65]], was = inner.map(q => wall(p, q));
    for (const form of [five.map((q, i) => (i === 1 ? [0.5, 0.05] as Spot : q)), five.map((q, i) => (i === 2 ? [0.62, 0.4] as Spot : q)), added(five, 0, [0.3, 0.12]), dropped(five, handles(five), 3)!]) { const n = withForm(p, form)!; assert.ok(shapeOf(n)); inner.forEach((q, i) => near(wall(n, q), was[i]!, by)); formOf(n).forEach((q, i) => near(q, form[i]!, 1e-6)); }
  }
  // Behind the projector there is no place: it is refused, and the last one stays.
  const steep: Piece = { ...made(five), cornerPin: pin([0.45, 0.1], [0.55, 0.1], [1, 0.9], [0, 0.9]) };
  assert.equal(withForm({ ...steep, part: [0.2, 0, 0.5, 0.2] }, [[0.2, 0], [0.7, 0], [0.7, 1]]), null);
  // Until it is placed, the numbers are those of the picture.
  const q = withForm(made(five), L)!; assert.deepEqual([q.cornerPin.tl, q.cornerPin.br].flat().map(v => +v.toFixed(12)), [0.1, 0.1, 0.5, 0.8]);
});
test('pulled on the wall: four points lie exactly under the hand, three as well', () => {
  const four: Spot[] = [[0.2, 0.2], [0.6, 0.3], [0.7, 0.8], [0.15, 0.6]], tri: Spot[] = [[0.2, 0.7], [0.4, 0.2], [0.7, 0.8]];
  for (const form of [four, tri]) { const p = made(form), s = shapeOf(p)!; let m = asMapping({ pieces: [p] }, p.name); assert.deepEqual(wallGrips(m, s), form.map((_, i) => i)); const goal = onWall(m, s); [[0.05, 0.1], [0.9, 0.15], [0.85, 0.9]].forEach((to, i) => { goal[i] = to as Spot; m = pullForm(m, s, i, to as Spot); assert.ok(!m.warp); onWall(m, s).forEach((q, k) => near(q, goal[k]!, 1e-7, `point ${k}`)); }); if (form === four) { let n = m; for (let k = 0; k < 20; k++) n = pullForm(n, s, 0, [0.88, 0.5]); const now = onWall(n, s); now.forEach((q, k) => { if (k) near(q, goal[k]!, 1e-6, 'through the others: they stay'); }); assert.ok(now[0]![0] > 0.3 && now[0]![0] < 0.8, `it goes as far as it can, and not until it is flat: ${now[0]}`); near([0, (now[0]![0] - 0.05) / 0.83 * 0.4 + 0.1], [0, now[0]![1]], 1e-3, 'on the way of the hand'); } }
});
test('more points: four carry the corners and the sides stay straight; with a curve every point goes where the hand puts it, and the others stay', () => {
  const p = made(five), s = shapeOf(p)!, m = asMapping({ pieces: [p] }, p.name), on = wallGrips(m, s); assert.equal(on.length, 4); const n = pullForm(m, s, on[0]!, [0.05, 0.1]); near(onWall(n, s)[on[0]!]!, [0.05, 0.1], 1e-7); for (const k of on.slice(1)) near(onWall(n, s)[k]!, onWall(m, s)[k]!, 1e-7);
  let worst = 0, bow = 0;
  for (const form of [five, L, [...five.slice(0, 2), [0.62, 0.2], ...five.slice(2)] as Spot[], ellipse([0.2, 0.2, 0.4, 0.5], SIZE)]) {
    const p = { ...made(form), cornerPin: slant }, s = shapeOf(p)!, c = toOwnCurve(asMapping({ pieces: [p] }, p.name), s), flat = onWall({ cornerPin: slant }, s); onWall(c, s).forEach((q, k) => { worst = Math.max(worst, Math.hypot(q[0] - flat[k]![0], q[1] - flat[k]![1])); });
    let m = c; const grips = handles(s), goal = onWall(m, s);
    for (const [n, by] of [[0, [0.04, -0.03]], [2, [-0.03, 0.05]], [3, [0.03, 0.03]]] as [number, Spot][]) { const i = grips[n]!, to: Spot = [goal[i]![0] + by[0], goal[i]![1] + by[1]]; goal[i] = to; m = pullForm(m, s, i, to); for (const k of grips) near(onWall(m, s)[k]!, goal[k]!, 1e-5, `${form.length} points, ${k}`); }
    if (form.length < 16) for (const i of sides(s)) { const a = s[i]!, b = s[(i + 1) % s.length]!, [u, v, w] = onWall(m, [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b]) as [Spot, Spot, Spot]; bow = Math.max(bow, Math.abs((w[0] - u[0]) * (v[1] - u[1]) - (w[1] - u[1]) * (v[0] - u[0])) / Math.hypot(w[0] - u[0], w[1] - u[1])); }
    onWall(toOwnCorners(m, s), s).forEach((q, k) => { if (anchors(s).includes(k)) near(q, onWall(m, s)[k]!, 1e-6); });
  }
  console.log(`corners to curve moves the outline ${(worst * 1920).toFixed(2)} px at most; a straight side bows ${(bow * 1920).toFixed(1)} px at most`); assert.ok(worst < 2e-3);
});
test('one point pulled in a curve: every other one stays, a hundred times over; one outside comes back; a new one and one less leave the rest', () => {
  for (const form of [five, L, ellipse([0.2, 0.2, 0.4, 0.5], SIZE)]) {
    const p = { ...made(form), cornerPin: slant }, s = shapeOf(p)!; let m = toOwnCurve(asMapping({ pieces: [p] }, p.name), s); const g = handles(s), first = onWall(m, s), flat = onWall({ cornerPin: slant }, s); for (const k of g) near(first[k]!, flat[k]!, 1e-6, 'Curve moves nothing');
    // Back and forth, one after the other: small errors do not add up.
    for (let n = 0; n < 100; n++) { const i = g[n % g.length]!, was = onWall(m, s), out = n % (2 * g.length) < g.length, to: Spot = [first[i]![0] + (out ? 0.02 : 0), first[i]![1] - (out ? 0.015 : 0)]; m = pullForm(m, s, i, to); const now = onWall(m, s); for (const k of g) near(now[k]!, k === i ? to : was[k]!, 1e-5, `${form.length} points, pull ${n}, point ${k}`); }
    // Another point of the outline: nothing of the bent picture moves.
    const bent: Piece = { ...p, ...m, name: 'Slice 1' }, inner: Spot[] = formOf(bent).map(q => [0.4 + (q[0] - 0.4) * 0.5, 0.4 + (q[1] - 0.4) * 0.5]), f = formOf(bent), more = withForm(bent, added(f, 0, [f[0]![0] * 0.5 + f[1]![0] * 0.5, f[0]![1] * 0.5 + f[1]![1] * 0.5 + 0.004]))!, less = withForm(bent, dropped(f, handles(f), g[2]!)!)!;
    for (const q of [...inner, ...f]) { near(wall(more, q), wall(bent, q), 1e-6, 'one more'); near(wall(less, q), wall(bent, q), 1e-6, 'one less'); }
    // Taken by its corners it keeps its curve, and the switch itself changes nothing.
    m = pullForm(m, s, g[1]!, [first[g[1]!]![0] + 0.03, first[g[1]!]![1] - 0.02]); assert.equal(toOwnCorners(m, s), m); const on = wallGrips(m, s, true), was = onWall(m, s); assert.equal(on.length, 4); const to: Spot = [was[on[0]!]![0] + 0.03, was[on[0]!]![1] + 0.02], w = pullForm(m, s, on[0]!, to, true); assert.ok(w.warp && w !== m); on.forEach((k, i) => near(onWall(w, s)[k]!, i ? was[k]! : to, 1e-5, 'corner')); 
  }
  // What was never pulled goes back to true corners.
  const p = made(five), s = shapeOf(p)!, m = asMapping({ pieces: [p] }, p.name); assert.ok(!toOwnCorners(toOwnCurve(m, s), s).warp);
  // The top point went out with the corners: it comes in step by step and does not jump, also when it is pulled only sideways.
  const on = wallGrips(m, s), up = toOwnCurve({ ...m, cornerPin: pin([0.1, -0.2], [0.9, -0.1], [0.9, 0.9], [0.1, 0.9]) }, s), i = onWall(up, s).findIndex(q => q[1] < 0); assert.ok(on.length === 4 && i >= 0); const at = onWall(up, s)[i]!, side = pullForm(up, s, i, [at[0] + 0.02, at[1]]); near(onWall(side, s)[i]!, [at[0] + 0.02, at[1]], 1e-5); near(onWall(pullForm(up, s, i, [at[0], at[1] - 0.3]), s)[i]!, at, 1e-5, 'not further out'); near(onWall(pullForm(up, s, i, [at[0], 0.1]), s)[i]!, [at[0], 0.1], 1e-5, 'back in');
});
test('the inside counts: a click, a hole, and the points that belong together', () => {
  const a = { ...made(L), name: 'A' }, lay = { pieces: [a] }; assert.equal(slicesAt(lay, 'Picture', [0.2, 0.6])[0]?.name, 'A'); assert.equal(slicesAt(lay, 'Picture', [0.45, 0.7]).length, 0, 'in the box, not in the shape'); assert.equal(pieceAt(lay, [0.2, 0.6]), 'A'); assert.equal(pieceAt(lay, [0.45, 0.7]), null);
  const big: Spot[] = [[0, 0], [1, 0], [1, 1], [0, 1]], h = holed(big, [[0.4, 0.4], [0.6, 0.4], [0.5, 0.6]]) as Spot[]; assert.equal(h.length, 9); assert.ok(!insideOf(h, [0.5, 0.45])); assert.ok(insideOf(h, [0.2, 0.5])); assert.equal(places(h).length, 7); assert.equal(sides(h).length, 7); assert.equal(crossing(h), null);
  const two = holed(h, [[0.7, 0.7], [0.9, 0.7], [0.8, 0.9]]) as Spot[]; assert.ok(!insideOf(two, [0.8, 0.75]) && !insideOf(two, [0.5, 0.45]) && insideOf(two, [0.65, 0.65])); const i = h.findIndex(p => p[0] === h[places(h).find(k => h.filter(q => q[0] === h[k]![0] && q[1] === h[k]![1]).length > 1)!]![0]), t = pulled(h, handles(h), i, [h[i]![0] + 0.02, h[i]![1] + 0.02]); assert.equal(places(t).length, 7, 'both of a pair move');
  for (const bad of [[[0.4, 0.4], [1.2, 0.4], [0.5, 0.6]], [[0.4, 0.4], [0.5, 0.4]]] as Spot[][]) assert.equal(typeof holed(L, bad), 'string');
});
test('along a line: two slices, each where it lay, no dark thread between them; a straight cut leaves rectangles', () => {
  for (const [p, a, b] of [[{ ...made(five), cornerPin: slant }, [0.1, 0.2], [0.8, 0.75]], [{ ...made(ellipse([0.2, 0.2, 0.5, 0.5], SIZE)), warp: round, cornerPin: slant }, [0.3, 0.1], [0.6, 0.9]], [{ name: 'Slice 1', input: 'Picture', part: [0.1, 0.1, 0.6, 0.7], cornerPin: slant }, [0, 0.2], [0.9, 0.6]]] as [Piece, Spot, Spot][]) {
    const r = cutAlong({ pieces: [p] }, p.name, a, b, SIZE); assert.ok(typeof r !== 'string', String(r)); const [x, y] = r.pieces!; assert.equal(r.pieces!.length, 2); assert.ok(shapeOf(x!) && shapeOf(y!)); assert.equal(y!.name, 'Slice 1'); assert.equal(x!.name, 'Slice 2');
    for (let u = 0; u <= 60; u++) for (let v = 0; v <= 60; v++) { const q: Spot = [u / 60 + 1e-3, v / 60 + 1e-3], was = insideOf(formOf(p), q), is: Piece[] = r.pieces!.filter(k => insideOf(formOf(k), q)); assert.equal(is.length > 0, was); for (const k of is) near(wall(k, q), wall(p, q), 1e-6); }
    const t: Spot = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; assert.equal(r.pieces!.filter(k => insideOf(formOf(k), t)).length, 2, 'both reach over the line');
  }
  const plain = cutAlong({}, 'Picture', [0.5, 0], [0.5, 1], SIZE); assert.ok(typeof plain !== 'string'); assert.deepEqual(plain.pieces!.map(p => p.part).sort(), [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]]); assert.ok(plain.pieces!.every(p => !p.projMask)); assert.deepEqual(plain.pieces!.map(p => p.name).sort(), ['Slice 1', 'Slice 2']);
  assert.match(cutAlong({ pieces: [made(five)] }, 'Slice 1', [0, 0], [0.1, 0], SIZE) as string, /does not cross/); assert.match(cutAlong({ pieces: [{ ...made(five), projMask: { polys: [[[0, 0], [1, 0], [0, 1]]] } }] }, 'Slice 1', [0, 0], [1, 1], SIZE) as string, /mask/);
});
test('with the others: split, duplicate, moved as a whole, beside and in the place of the picture', () => {
  const p = { ...made(ellipse([0.2, 0.2, 0.4, 0.4], SIZE)), cornerPin: slant }, r = split({ pieces: [p] }, 'Slice 1', { columns: 2, rows: 2, overlap: 0 }, SIZE)!; assert.equal(r.pieces!.length, 4); assert.ok(r.pieces!.every(shapeOf)); for (const q of [[0.3, 0.3], [0.5, 0.5], [0.5, 0.3]] as Spot[]) { const k = r.pieces!.find(x => insideOf(formOf(x), q))!; near(wall(k, q), wall(p, q), 1e-6); }
  // Of three by three of a triangle some hold nothing of it: they are none, and none of the others is larger than its part.
  const tri = split({ pieces: [made([[0.1, 0.1], [0.9, 0.1], [0.1, 0.9]])] }, 'Slice 1', { columns: 3, rows: 3, overlap: 0 }, SIZE)!; assert.equal(tri.pieces!.length, 6); assert.ok(tri.pieces!.every(x => !x.hidden)); assert.equal(split({ pieces: [{ ...made(five), hidden: true }] }, 'Slice 1', { columns: 2, rows: 1, overlap: 0 }, SIZE)!.pieces!.every(x => x.hidden), true);
  const d = duplicate({ pieces: [p] }, 'Slice 1')!; assert.deepEqual(d.pieces![1]!.projMask, p.projMask); const w = withPart(p, [0, 0, 0.4, 0.4]); assert.deepEqual(w.projMask, p.projMask); assert.deepEqual(w.cornerPin, slant);
  const n = newForm({}, 'Picture', five)!; assert.equal(n.instead, 'Picture'); const lay = putSlice({}, n.slice, n.instead); assert.equal(lay.pieces!.length, 1); const next = newForm(lay, 'Picture', L)!; assert.equal(next.instead, undefined); assert.equal(piecesOf(putSlice(lay, next.slice)).length, 2);
  const all = newForm({}, 'Picture', ellipse([0, 0, 1, 1], SIZE))!, one = putSlice({}, all.slice, all.instead); assert.ok(!one.pieces && one.mapping!.projMask, 'one that takes all is the picture with a mask'); assert.equal(newForm(one, 'Picture', L)!.instead, undefined, 'and it stays beside the next'); assert.ok(setPiece(one, 'Picture', one.mapping!).mapping);
});
test('drawn by hand: few clean points, corners stay, round stays round; what is wrong is said', () => {
  const box = { w: 480, h: 270 }, circle = Array.from({ length: 120 }, (_, i): Spot => [0.5 + 0.2 * Math.cos(i / 119 * 6.4) + 0.002 * Math.sin(i * 7), 0.5 + 0.33 * Math.sin(i / 119 * 6.4)]), c = free(circle, box, SIZE); assert.ok(c.length <= MOST_SPOTS && c.length > 24, `${c.length}`); assert.equal(crossing(c), null); assert.ok(Math.abs(areaOf(c) - Math.PI * 0.2 * 0.33) < 0.012, `${areaOf(c)}`); assert.ok(handles(c).length <= 16);
  const edge = (a: Spot, b: Spot) => Array.from({ length: 30 }, (_, i): Spot => [a[0] + (b[0] - a[0]) * i / 30, a[1] + (b[1] - a[1]) * i / 30 + 0.001 * Math.sin(i)]), sq = free([...edge([0.2, 0.2], [0.7, 0.2]), ...edge([0.7, 0.2], [0.7, 0.8]), ...edge([0.7, 0.8], [0.2, 0.8]), ...edge([0.2, 0.8], [0.2, 0.21])], box, SIZE); assert.equal(sq.length, 4, `${sq.length}`);
  const eight: Spot[] = [[0.1, 0.1], [0.6, 0.6], [0.6, 0.1], [0.1, 0.4]]; assert.ok(crossing(eight)); const u = uncross(eight); assert.equal(crossing(u), null); assert.ok(across([0, 0], [1, 1], [0, 1], [1, 0])); assert.equal(across([0, 0], [1, 1], [0, 0], [1, 0]), null);
  assert.equal(wrongForm(five, SIZE), null); assert.match(wrongForm(eight, SIZE)!, /cross/); assert.match(wrongForm(five.slice(0, 2), SIZE)!, /three/); assert.match(wrongForm(five.map(([x, y]) => [x / 2000, y / 2000]), SIZE)!, /small/); assert.match(wrongForm(ellipse([0, 0, 1, 1], SIZE).flatMap(p => [p, [p[0] * 0.999, p[1]] as Spot]), SIZE)!, /at most/);
  assert.deepEqual(clean([[-1, 0.5], [-1, 0.5], [2, 3]]), [[0, 0.5], [1, 1]]); const e = ellipse([0.1, 0.2, 0.5, 0.6], SIZE); assert.ok(e.length % 4 === 0 && e.length <= 160); assert.deepEqual(boxOf(e).map(v => +v.toFixed(9)), [0.1, 0.2, 0.5, 0.6]); assert.equal(half(e, [0.35, 0], [0.35, 1], 1).some(p => p[0] < 0.35 - 1e-9), false); assert.equal(ofBox([[0, 0]], [0.1, 0.2, 1, 1])[0]![1], 0.2);
});
