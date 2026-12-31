// The counting of the 2D sheet: outlines, copies, what lies under a finger. What it looks like: test/two-d-real.cjs and test/look.cjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DRAW, MAX_COPIES, type Value } from '@artlux/ix-contracts';
import type { Ctx } from '../src/api.ts';
import { apply, flat, inverse, seen, times, type Mat } from '../src/two-d/flat.ts';
import { Group, Mask, type Flat, type Leaf, type Touch } from '../src/two-d/layer.ts';
import { codeOf, qrCode } from '../src/two-d/qr.ts';
import { firstOf, fromRight, signs } from '../src/two-d/letters.ts';
import { paints } from '../src/two-d/paint.ts';
import { holders, shapes } from '../src/two-d/shapes.ts';
import { touch, type Sheet } from '../src/two-d/sheet.ts';
import { arc, boxOfLines, flatten, inside, length, near, part, polygon, star, svg, type Outline } from '../src/two-d/shape.ts';

const p = (x: number, y: number) => ({ x, y }), close = (a: number, b: number, by = 1e-6, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} is not ${b}`), lines = (o: Outline) => o.map(flatten), ID: Mat = [1, 0, 0, 1, 0, 0];
const srt = (x: number, y: number, turn = 0, s = 1) => { const a = turn * Math.PI / 180, c = Math.cos(a) * s, d = Math.sin(a) * s; return { kind: 'transform' as const, m: [c, 0, d, 0, 0, 1, 0, 0, -d, 0, c, 0, x, 0, y, 1] }; };
/** A node without a core: names on wires are the things themselves. */
function node<T = Leaf>(use: string, input: Record<string, unknown>) {
  const said: string[] = [], outs: Record<string, unknown> = {}, events: string[] = [], m = [...shapes, qrCode, ...holders, ...paints].find(m => m.use === `artlux/${use}@1`)!;
  const ctx = { problem: (t: string) => { said.push(t); }, copies() {}, all: (v: unknown) => (Array.isArray(v) ? v : v == null ? [] : [v]).filter(x => x != null), get: (v: unknown) => v ?? null, picture: (v: unknown) => v ?? null, out: (k: string, v: unknown) => { outs[k] = v; }, emit: (k: string) => { events.push(k); } } as unknown as Ctx;
  const state = m.make(ctx, input as Record<string, Value>), set = (i: Record<string, unknown>): void => { said.length = 0; m.update(ctx, state, i as Record<string, Value>); }; set(input);
  return { it: m.gives(state) as T, set, said, outs, events, free: () => m.free?.(state) };
}
const hit = (l: Flat, x: number, y: number) => l.hit(x, y, ID, 0);

test('a part of the letters: whole signs, and each line is the line of the whole text', () => {
  const l = ['Été 👩‍👩‍👧', 'no e\u0301nd'].map(signs), at = (q: number) => firstOf(l, q); assert.deepEqual(l.map(x => x.length), [5, 6]);
  assert.deepEqual(at(0), ['', '']); assert.deepEqual(at(1), ['Été 👩‍👩‍👧', 'no e\u0301nd']); assert.deepEqual(at(4 / 11), ['Été ', '']); assert.deepEqual(at(5 / 11), ['Été 👩‍👩‍👧', '']); assert.deepEqual(at(9 / 11), ['Été 👩‍👩‍👧', 'no e\u0301']);
  for (let n = 0, was = 0; n <= 100; n++) { const now = at(n / 100).join('').length; assert.ok(now >= was); was = now; } assert.deepEqual(firstOf([[], []], 0.5), ['', '']); assert.deepEqual(firstOf([], 0.5), []);
  assert.deepEqual(['שלום', '12 مرحبا', 'Hello', '', '12', 'Bonjour שלום'].map(fromRight), [true, true, false, false, false, false]);
});
test('a QR code: one known code to the last square, French letters, and what is too long', () => {
  // Read back once by another program (jsQR), as 46 other texts of up to 1,600 letters.
  const known = '1fd327f 1051341 175165d 175545d 175665d 1048641 1fd557f 1dd00 d6775f cac041 249837 1226382 8701cb d949c9 1565567 db1712 13cebf8 11b1b 1fd775b 104e519 175a9f9 174f23c 1751911 105215a 1fc63e3'.split(' ').map(r => [...parseInt(r, 16).toString(2).padStart(25, '0')].map(b => b === '1'));
  const c = codeOf('https://example.org')!; assert.deepEqual(c.dark, known); assert.equal(c, codeOf('https://example.org'), 'counted once');
  const all = c.dark.map(r => r.map(() => 0)); for (let j = 0; j < c.runs.length; j += 4) { const [x, y, w, h] = c.runs.slice(j, j + 4) as [number, number, number, number]; for (let a = 0; a < h; a++) for (let b = 0; b < w; b++) all[y + a]![x + b]!++; } assert.deepEqual(all.map(r => r.map(Boolean)), c.dark, 'the shape is the code');
  assert.ok(codeOf('Été à la mer, œuvre 5 €')); assert.ok(codeOf('\ud83d'), 'half an emoji'); assert.ok(codeOf('a'.repeat(1663))); assert.equal(codeOf('a'.repeat(1664)), null);
});
test('QRCode: a white field with a free border, one finger touches all of it, and it says what a phone cannot read', () => {
  const q = node<Flat>('qr-code', { Text: 'https://example.org', Size: 330, At: p(100, 0) }); assert.deepEqual([q.said, q.outs.Fits, q.it.size()], [[], true, 1]);
  assert.equal(hit(q.it, 100, 0), 0); assert.equal(hit(q.it, 264, 164), 0); assert.equal(hit(q.it, 266, 0), -1);
  // 25 squares and 4 free ones on each side, 10 wide each. The first corner is dark, its second ring is not.
  q.set({ Text: 'https://example.org', Size: 330, Ground: false }); const s = (x: number, y: number) => q.it.shows(-165 + 40 + x * 10 + 5, -165 + 40 + y * 10 + 5, ID, 0); assert.deepEqual([s(0, 0), s(1, 1), s(2, 2), s(-1, 0), s(24, 24)], [true, false, true, false, true]); assert.equal(hit(q.it, -160, -160), 0);
  q.set({ Text: ['a', 'x'.repeat(3000)], Size: 100, At: [p(0, 0), p(300, 0)] }); assert.match(q.said[0]!, /^A text of 3000 letters is too long/); assert.equal(q.outs.Fits, false); assert.equal(hit(q.it, 0, 0), 0); assert.equal(hit(q.it, 300, 0), -1);
  q.set({ Text: '', Size: 100 }); assert.deepEqual([q.said, q.outs.Fits, hit(q.it, 0, 0)], [[], true, -1]);
  const ink = (g: number) => ({ kind: 'fill', colour: { r: g, g, b: g }, opacity: 1, stamp: 1, width: 1 }); q.set({ Text: 'a', Paint: [ink(1)] }); assert.match(q.said[0]!, /too light for the white field/); q.set({ Text: 'a', Paint: [ink(1)], Ground: false }); assert.match(q.said[0]!, /Not every phone/); q.set({ Text: 'a', Paint: [ink(0.2)] }); assert.deepEqual(q.said, []);
});
test('every node of the shelf 2D is drawn by somebody', () => {
  const here = new Set([...shapes, qrCode, ...holders, ...paints].map(m => m.use)); assert.deepEqual(Object.keys(DRAW).filter(u => DRAW[u]!.category === '2D' && !here.has(u)), ['artlux/renderer-2d@1', 'artlux/tracking-picture@1', 'artlux/svg-file@1', 'artlux/text-2d@1'], 'these need the page: two-d-real.cjs, svg-real.cjs, tests/interactive/tracking-picture.cjs');
});
test('a Transform of the graph is read as the canvas counts, turned clockwise', () => {
  const m = flat(srt(10, 20, 90, 2) as Value), [x, y] = apply(m, 1, 0); close(x, 10); close(y, 22);
  const back = times(inverse(m)!, m); back.forEach((v, i) => close(v, ID[i]!, 1e-9)); assert.equal(inverse([1, 1, 1, 1, 0, 0]), null);
  assert.deepEqual(flat({ kind: 'transform', m: [NaN, ...Array(15).fill(0)] } as Value), ID); assert.deepEqual(flat(null), ID);
  const b = seen(flat(srt(0, 0, 45) as Value), { x0: -1, y0: -1, x1: 1, y1: 1 }); close(b.x1, Math.SQRT2); close(b.y0, -Math.SQRT2);
});
test('arc: from the top, clockwise, by turns', () => {
  const quarter = lines(arc(100, 50, 0, 0.25)); assert.ok(inside(quarter, 53, -53)); assert.ok(!inside(quarter, -53, -53)); assert.ok(!inside(quarter, 20, -20));
  const ring = lines(arc(100, 50, 0, 1)); assert.ok(inside(ring, 0, 75) && inside(ring, -75, 0)); assert.ok(!inside(ring, 0, 0)); close(length(arc(100, 0, 0, 1)), 2 * Math.PI * 100, 0.3);
  assert.deepEqual(arc(100, 50, 0.3, 0.3), []); assert.deepEqual(arc(0, 0, 0, 1), []); assert.ok(inside(lines(arc(50, 100, 0.5, 0.25)), 53, 53), 'the other way round is the same piece');
});
test('star: Inside 1 is a regular shape', () => {
  const t = star(100, 1, 3); assert.equal(t[0]!.to.length / 6 + 1, 3); close(length(t), 3 * 100 * Math.sqrt(3), 1e-6); assert.equal(star(100, 0.5, 5)[0]!.to.length / 6 + 1, 10); assert.ok(!inside(lines(star(100, 0.2, 5)), 0, 60));
});
test('polygon: closed, open, smooth goes through its points', () => {
  const q = [p(0, 0), p(10, 0), p(10, 10), p(0, 10)]; close(length(polygon(q, true, 0)), 40); close(length(polygon(q, false, 0)), 30);
  const s = flatten(polygon(q, true, 1)[0]!); for (const c of q) assert.ok(near([s], c.x, c.y) < 1e-9); assert.ok(boxOfLines([s])!.y0 < -0.5); assert.deepEqual(polygon([p(0, 0)], true, 0), []);
});
test('an SVG path is read whole, and a fault is said in plain words', () => {
  const box = (s: string) => { const r = svg(s); assert.equal(r.wrong, undefined, s); return boxOfLines(lines(r.outline)); };
  assert.deepEqual(box('M0 0H10V10h-10z'), { x0: 0, y0: 0, x1: 10, y1: 10 }); assert.deepEqual(box('m1 1 9 9'), { x0: 1, y0: 1, x1: 10, y1: 10 }); assert.deepEqual(box('M0,0L.5.5-1-1'), { x0: -1, y0: -1, x1: 0.5, y1: 0.5 });
  const c = box('M-100,0a100 100 0 1 1 200 0 100,100 0 01-200 0z')!; close(c.y0, -100, 0.1); close(c.y1, 100, 0.1); close(box('M0 0A5 5 0 0 1 100 0')!.y0, -50, 0.05);
  assert.deepEqual(flatten(svg('M0 0Q50 100 100 0T200 0').outline[0]!).slice(-2), [200, 0]); assert.ok(box('M0 0C0 50 50 50 50 0S100-50 100 0')!.y0 < -30);
  const after = svg('M0 0h10v10zl5 5').outline; assert.equal(after.length, 2); assert.deepEqual([after[1]!.x, after[1]!.y], [0, 0]); assert.equal(svg('<svg><path d="M0 0h9"/><path fill="none" d=\'M1 1v9\'/></svg>').outline.length, 2);
  for (const [s, says] of [['L1 1', /starts with M/], ['hello', /not a letter|starts with M/], ['M0 0 X', /"X" is not a letter/], ['M0 0 L10', /"L" needs 2 numbers, 1 is there/], ['M0 0 A1 1 0 2 1 5 5', /needs 7/], ['  ', /empty/], ['12 13', /starts with M/], ['<svg/>', /no path/], [`M0 0${' '.repeat(500_000)}`, /too long/]] as const) { const r = svg(s); assert.match(r.wrong ?? '', says, s); assert.deepEqual(r.outline, []); }
});
test('Part cuts by length, over several lines, and keeps curves', () => {
  const o = svg('M0 0L100 0M0 50L0 150').outline; close(length(part(o, 0.75)), 150); assert.equal(part(o, 0.4).length, 1); assert.equal(part(o, 1), o); assert.deepEqual(part(o, 0), []);
  const c = svg('M0 0C0 100 100 100 100 0z').outline, all = length(c); for (const s of [0.1, 0.5, 0.83, 0.99]) close(length(part(c, s)), all * s, all * 0.003, `${s}`); assert.ok(!Number.isNaN(part(c, 0.4)[0]!.to[0]!));
});
test('copies: the longest list, the shorter starts again, through a Group', () => {
  const l = node('circle', { Radius: [10, 20], At: [p(0, 0), p(100, 0), p(200, 0)] }); assert.equal(l.it.count, 3); assert.equal(hit(l.it, 115, 0), 1); assert.equal(hit(l.it, 215, 0), -1); assert.equal(hit(l.it, 205, 0), 2);
  const g = node<Group>('group-2d', { Layers: [l.it], Transform: [srt(0, 0), srt(0, 500)] }); assert.equal(hit(g.it, 0, 500), 3); assert.equal(hit(g.it, 100, 0), 1);
  assert.equal(node('circle', { Radius: [] }).it.count, 0); const many = node('circle', { Radius: Array(MAX_COPIES + 5).fill(1) }); assert.equal(many.it.count, MAX_COPIES); assert.match(many.said[0]!, /10005/);
  const dots = node('points', { Points: [p(0, 0), p(50, 0)], Size: [10, 20, 30] }); assert.equal(dots.it.count, 3); assert.equal(hit(dots.it, 0, 0), 2, 'the last dot is on top'); assert.match(node('points', { Points: [p(0, 0), 3] }).said[0]!, /list of points/); assert.equal(node('points', { Points: [] }).it.body, null);
});
test('what lies on top is found first; a line can be touched by a finger; a ring has a hole', () => {
  const pile = node('rectangle', { Width: 100, Height: 100, At: [p(0, 0), p(20, 0), p(40, 0)] }); assert.equal(hit(pile.it, 30, 0), 2); assert.equal(hit(pile.it, -40, 0), 0);
  const l = node('line', { From: p(0, 0), To: p(100, 0) }); assert.equal(hit(l.it, 50, 9), 0); assert.equal(hit(l.it, 50, 30), -1); const wide = node('line', { From: p(0, 0), To: p(100, 0), Paint: [node('stroke', { Width: 80 }).it] }); assert.equal(hit(wide.it, 50, 30), 0);
  assert.equal(hit(node('arc', { Radius: 100, Inside: 50, From: 0, To: 1 }).it, 0, 0), -1); assert.equal(hit(node('circle', { Radius: 100, Transform: srt(0, 0, 0, 0) }).it, 0, 0), -1);
});
test('a mask lets the finger through where it shows', () => {
  const m = node<Mask>('mask-2d', { Layers: [node('rectangle', { Width: 400, Height: 400 }).it], Mask: node('circle', { Radius: 50 }).it }); assert.equal(hit(m.it, 0, 0), 0); assert.equal(hit(m.it, 100, 0), -1);
  m.set({ Layers: [node('rectangle', { Width: 400, Height: 400 }).it], Mask: node('circle', { Radius: 50 }).it, Invert: true }); assert.equal(hit(m.it, 0, 0), -1); assert.equal(hit(m.it, 100, 0), 0);
});
test('Touchable: the topmost, the number of the copy, what is not touchable lets through', () => {
  const t = node<Touch>('touch-2d', { Layers: [node('circle', { Radius: 50, At: [p(0, 0), p(200, 0)] }).it] }), g = node<Group>('group-2d', { Layers: [t.it, node('rectangle', { Width: 900, Height: 900 }).it] });
  const f = g.it.find(200, 0, ID, 0)!; assert.equal(f.touch, t.it); assert.equal(f.which, 1); assert.equal(g.it.find(400, 0, ID, 0), null);
  t.it.down(7, 1); assert.deepEqual(t.outs, { Down: true, Which: 1 }); t.it.down(8, 0); t.it.up(7, true); assert.equal(t.outs.Down, true); t.it.up(8, false); assert.equal(t.outs.Down, false); assert.deepEqual(t.events, ['Tapped']);
  // Three cards with a word on each (a text needs the page, so here a small plate stands for it): what the pin Which says of it, and why a card that is touched stands alone in its Touchable.
  const three = [p(-300, 0), p(0, 0), p(300, 0)], plates = node('rectangle', { Width: 250, Height: 200, At: three }), words = node('rectangle', { Width: 90, Height: 40, At: three }), both = node<Touch>('touch-2d', { Layers: [plates.it, words.it] }).it;
  assert.deepEqual([[0, 80], [0, 0], [300, 0]].map(([x, y]) => both.find(x!, y!, ID, 0)?.which), [1, 4, 5]);
  t.set({ Layers: [node('circle', { Radius: 50 }).it], Enabled: false }); assert.equal(g.it.find(0, 0, ID, 0), null);
});
/** Is anything of it drawn: does it ask the sheet for a place. */
const drawn = (l: Flat): number => { let n = 0; const v = { leaf: () => { n++; }, picture: () => { n++; }, group: (_o: number, _m: string, f: () => void) => f(), mask: (f: () => void) => f() }; l.walk(v, ID, 0); return n; };
test('an empty list on a paint: nothing to draw with it, and nothing to touch; the other paints of the shape stay', () => {
  for (const [use, pin] of [['fill-paint', 'Colour'], ['fill-paint', 'Opacity'], ['stroke', 'Colour'], ['stroke', 'Opacity'], ['stroke', 'Width'], ['gradient-paint', 'From'], ['gradient-paint', 'To'], ['gradient-paint', 'Opacity']] as const) {
    const ink = node(use, { [pin]: [] }), soft = node('soft', { Paint: ink.it, Glow: 9 }), what = `${use} ${pin}`; assert.deepEqual(ink.said, []);
    for (const i of [ink, soft]) { const c = node('circle', { Radius: 100, Paint: [i.it] }); assert.equal(drawn(c.it), 0, what); assert.equal(hit(c.it, 0, 0), -1, what); assert.equal(drawn(node('circle', { Paint: [i.it, node('fill-paint', {}).it] }).it), 1, what); }
    // The paint is changed in its place: the shape is not told.
    const c = node('circle', { Radius: 100, Paint: [ink.it] }); ink.set({}); assert.equal(drawn(c.it), 1, what); ink.set({ [pin]: [] }); assert.equal(drawn(c.it), 0, what);
  }
  const l = node('line', { From: p(0, 0), To: p(100, 0), Paint: [node('stroke', { Width: [] }).it] }); assert.equal(hit(l.it, 50, 0), -1);
});
test('a mask made of lines is open only on its lines', () => {
  const under = node('rectangle', { Width: 900, Height: 900 }).it, by = (shape: unknown, more = {}) => node<Mask>('mask-2d', { Layers: [under], Mask: shape, ...more }).it, ink = (Width: number, more = {}) => [node('stroke', { Width, ...more }).it];
  const ring = by(node('circle', { Radius: 300, Paint: ink(20) }).it); assert.equal(hit(ring, 0, 0), -1); assert.equal(hit(ring, 300, 0), 0); assert.equal(hit(ring, 0, -309), 0); assert.equal(hit(ring, 0, -311), -1); assert.equal(hit(ring, 289, 0), -1);
  const not = by(node('circle', { Radius: 300, Paint: ink(20) }).it, { Invert: true }); assert.equal(hit(not, 0, 0), 0); assert.equal(hit(not, 300, 0), -1);
  const frame = by(node('rectangle', { Width: 400, Height: 200, Paint: ink(20) }).it); assert.equal(hit(frame, 0, 0), -1); assert.equal(hit(frame, 195, 0), 0); assert.equal(hit(frame, 0, 105), 0); assert.equal(hit(frame, 209, 109), 0); assert.equal(hit(frame, 0, 111), -1);
  const round = by(node('rectangle', { Width: 400, Height: 200, Round: 100, Paint: ink(20) }).it); assert.equal(hit(round, 199, 99), -1); assert.equal(hit(round, 100 + 100 * Math.SQRT1_2, 100 * Math.SQRT1_2), 0);
  const both = by(node('circle', { Radius: 300, Paint: [...ink(20), node('fill-paint', {}).it] }).it); assert.equal(hit(both, 0, 0), 0); assert.equal(hit(both, 309, 0), 0);
  const clear = by(node('circle', { Radius: 300, Paint: [node('fill-paint', { Opacity: 0 }).it] }).it); assert.equal(hit(clear, 0, 0), -1);
  const star = by(node('star', { Radius: 300, Paint: ink(10) }).it); assert.equal(hit(star, 0, 0), -1); assert.equal(hit(star, 0, -299), 0);
  // A finger is wide, a mask is not.
  const line = by(node('line', { From: p(0, 0), To: p(100, 0), Paint: ink(4) }).it); assert.equal(hit(line, 50, 9), -1); assert.equal(hit(line, 50, 1), 0); const dot = by(node('points', { Points: [p(0, 0)], Size: 4 }).it); assert.equal(hit(dot, 9, 0), -1); assert.equal(hit(dot, 1, 0), 0);
  // Through a group and a mask in the mask; each copy with its own width.
  const g = node<Group>('group-2d', { Transform: [srt(0, 0), srt(500, 0)], Layers: [node('circle', { Radius: 100, Paint: [node('stroke', { Width: [10, 60] }).it] }).it] }).it; assert.equal(hit(by(g), 125, 0), -1); assert.equal(hit(by(g), 425, 0), 0); assert.equal(hit(by(g), 0, 0), -1);
  assert.equal(hit(by(node('group-2d', { Opacity: 0, Layers: [under] }).it), 0, 0), -1); assert.equal(hit(by(ring), 0, 0), -1); assert.equal(hit(by(ring), 300, 0), 0);
});
/** Two pieces that a finger can touch, on a sheet without a card. */
const pieces = () => { const t = node<Touch>('touch-2d', { Layers: [node('circle', { Radius: 50, At: [p(0, 0), p(200, 0)] }).it] }), s = { layers: [t.it], fingers: new Map() } as unknown as Sheet; return { t, at: (kind: 'down' | 'move' | 'up' | 'cancel', x: number, y = 0, finger = 1) => touch(s, p(x, y), kind, finger) }; };
test('At: where the finger is; it goes with it, also beside the drawing, and stays where it was lifted', () => {
  const { t, at } = pieces(); at('move', 9); assert.deepEqual(t.outs, {}); assert.ok(!at('down', 400)); assert.deepEqual(t.outs, {}, 'beside it nothing is said');
  assert.ok(at('down', 30, 10)); assert.deepEqual(t.outs, { Down: true, Which: 0, At: p(30, 10) }); assert.ok(at('move', 700, -300)); assert.deepEqual(t.outs, { Down: true, Which: 0, At: p(700, -300) }, 'it is still the one that came down here');
  at('up', 710, -300); assert.deepEqual(t.outs, { Down: false, Which: 0, At: p(710, -300) }); assert.deepEqual(t.events, []); at('move', 0); assert.deepEqual(t.outs.At, p(710, -300));
  at('down', 10); at('up', 12); assert.deepEqual([t.outs.At, t.events], [p(12, 0), ['Tapped']]);
});
test('At belongs to Which: the finger that came down last has it, and nobody takes it over with a jump', () => {
  const { t, at } = pieces(); at('down', 0); at('down', 210, 0, 2); assert.deepEqual(t.outs, { Down: true, Which: 1, At: p(210, 0) }); at('move', -30); assert.deepEqual(t.outs.At, p(210, 0), 'the first one is not asked any more'); at('move', 250, 5, 2); assert.deepEqual(t.outs.At, p(250, 5));
  at('up', 260, 5, 2); at('move', -90); assert.deepEqual(t.outs, { Down: true, Which: 1, At: p(260, 5) }, 'the first one still lies there'); at('up', -90); assert.equal(t.outs.Down, false); assert.deepEqual(t.outs.At, p(260, 5));
});
test('a finger that is lost, and one whose Touchable was switched off or begins again: nothing is down, and At stays', () => {
  const { t, at } = pieces(); at('down', 0); at('move', 40); at('cancel', 0); assert.deepEqual(t.outs, { Down: false, Which: 0, At: p(40, 0) }, 'the place of a lost finger is no place'); assert.deepEqual(t.events, []);
  at('down', 5); at('down', 205); assert.deepEqual(t.outs, { Down: true, Which: 1, At: p(205, 0) }, 'its up was lost'); at('up', 205);
  const layers = [node('circle', { Radius: 50 }).it]; at('down', 0); t.set({ Layers: layers, Enabled: false }); assert.equal(t.outs.Down, false); t.set({ Layers: layers }); at('move', 44); assert.deepEqual(t.outs.At, p(0, 0), 'it must come down anew'); at('up', 44); assert.equal(t.outs.Down, false); at('down', 7); assert.deepEqual([t.outs.Down, t.outs.At], [true, p(7, 0)]);
  t.free(); at('move', 20); assert.deepEqual([t.outs.Down, t.outs.At], [false, p(7, 0)]);
});
test('Which goes on from wire to wire, and then from copy to copy of a group', () => {
  const c = (x: number[]) => node('circle', { Radius: 20, At: x.map(x => p(x, 0)) }).it, at = (l: Flat, x: number, y = 0) => l.find(x, y, ID, 0)?.which;
  const two = node<Touch>('touch-2d', { Layers: [c([-300]), c([300])] }).it; assert.deepEqual([at(two, -300), at(two, 300)], [0, 1]);
  const l = [c([0, 100]), node('group-2d', { Transform: [srt(0, 100), srt(0, 200)], Layers: [c([0]), c([100, 200])] }).it, c([300])], t = node<Touch>('touch-2d', { Layers: l }).it;
  assert.deepEqual([at(t, 0), at(t, 100), at(t, 0, 100), at(t, 100, 100), at(t, 200, 100), at(t, 0, 200), at(t, 200, 200), at(t, 300)], [0, 1, 2, 3, 4, 5, 7, 8]);
  const g = node<Group>('group-2d', { Transform: [srt(0, 0), srt(0, 500)], Layers: [c([700]), t] }).it; assert.deepEqual([at(g, 0), at(g, 300), at(g, 0, 500), at(g, 300, 500)], [0, 8, 9, 17], 'copies of a group around the Touchable');
  assert.equal(at(node<Touch>('touch-2d', { Layers: [node('mask-2d', { Layers: [c([0]), c([50])] }).it, node('touch-2d', { Enabled: false, Layers: [c([100])] }).it, c([200])] }).it, 200), 3);
});
test('a Touchable that goes while a finger is on it says that nothing is down', () => {
  const t = node<Touch>('touch-2d', { Layers: [node('circle', {}).it] }); t.it.down(1, 0); assert.equal(t.outs.Down, true); t.free(); assert.equal(t.outs.Down, false); assert.deepEqual(t.events, []); t.it.up(1, true); assert.deepEqual(t.events, []);
});
