// No action on a slice moves light, loses it, or lights what a mask made dark: with shapes, holes and masks drawn by chance. Run by `npm run ix map`.
import './hook.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Mapping, Piece } from '@artlux/ix-contracts';
import type { Spot } from '../src/mapping.ts';
const { across, apart, clean, crossing, cutLoops, ellipse, handles, holed, insideOf, loopsOf, MOST_SPOTS, ofBox, pulled, reach, shapeOf, wrongForm } = await import('../src/forms.ts');
const { cutAlong, formOf, newForm, pointed, withForm } = await import('../src/custom.ts');
const { newSlice, partOf, trySplit } = await import('../src/cut.ts');
const { onProjector } = await import('../src/mapping.ts');
const { piecesOf } = await import('../src/pieces.ts');

const SIZE = { width: 1920, height: 1080 };
/** Always the same chances. */
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const lit = (p: Piece, q: Spot): boolean => { if (p.hidden) return false; const [x, y, w, h] = partOf(p), u: Spot = [(q[0] - x) / w, (q[1] - y) / h]; if (u.some(v => v < 0 || v > 1)) return false; const l = p.projMask?.polys.filter(s => s.length > 2) ?? []; if (!l.length) return true; return l.some(s => insideOf(s, u)) === !!p.projMask!.keep; };
const wall = (p: Piece, q: Spot): Spot => { const [x, y, w, h] = partOf(p); return onProjector(p as Mapping)((q[0] - x) / w, (q[1] - y) / h); };
const GRID = Array.from({ length: 1600 }, (_, i): Spot => [(i % 40 + 0.37) / 40, (Math.floor(i / 40) + 0.41) / 40]);
/** `less`: places that may be dark now, as those outside of a new shape. The places right at a border say nothing: there one pixel may belong to both. */
function same(what: string, was: Piece[], is: Piece[], less: (q: Spot) => boolean = () => false): void {
  for (const q of GRID) {
    const by = was.filter(p => lit(p, q)), on = by.length > 0; if (([[3e-3, 0], [-3e-3, 0], [0, 3e-3], [0, -3e-3]] as Spot[]).some(d => was.some(p => lit(p, [q[0] + d[0], q[1] + d[1]])) !== on)) continue;
    const now = is.filter(p => lit(p, q)); if (!on) assert.equal(now.length, 0, `${what}: ${q} was dark, and is lit`); else if (!less(q)) assert.ok(now.length, `${what}: ${q} was lit, and is dark`);
    if (on) for (const p of now) { const a = wall(by[0]!, q), b = wall(p, q); assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6, `${what}: ${q} lies elsewhere on the wall`); }
  }
  for (const p of is) { const [x, y, w, h] = partOf(p); assert.ok(x >= 0 && y >= 0 && w >= 1e-3 - 1e-9 && h >= 1e-3 - 1e-9 && x + w <= 1 + 1e-9 && y + h <= 1 + 1e-9, `${what}: a part that no project takes`); for (const s of p.projMask?.polys ?? []) { assert.ok(s.length <= 256, `${what}: ${s.length} points`); if (shapeOf(p)) assert.equal(crossing(s), null, `${what}: it crosses itself`); } }
}
const star = (r: () => number): Spot[] => { const n = 3 + Math.floor(r() * 12), x = 0.2 + r() * 0.6, y = 0.2 + r() * 0.6; return clean(Array.from({ length: n }, (_, k): Spot => { const a = (k + r() * 0.8) / n * 2 * Math.PI, l = 0.02 + r() * 0.45; return [x + l * Math.cos(a), y + l * Math.sin(a)]; })); };
const U: Spot[] = [[0.2, 0.2], [0.35, 0.2], [0.35, 0.6], [0.6, 0.6], [0.6, 0.2], [0.75, 0.2], [0.75, 0.8], [0.2, 0.8]], slant = { tl: [0.1, 0.05], tr: [0.8, 0.2], br: [0.9, 0.95], bl: [0.05, 0.7] } as Mapping['cornerPin'];
const ring = holed(ellipse([0.2, 0.2, 0.5, 0.6], SIZE), ellipse([0.35, 0.4, 0.2, 0.2], SIZE)) as Spot[];
/** A hole as older files have it: the same way round as the outline. */
const oldHole = (s: Spot[], h: Spot[]): Spot[] => [...s.slice(0, 1), ...h, h[0]!, ...s];
const made = (form: Spot[]): Piece => { const n = newForm({}, 'Picture', form); assert.ok(n && typeof n !== 'string', String(n)); return { ...n.slice, cornerPin: slant }; };

test('split and cut, with shapes and holes drawn by chance: no light moves, goes, or comes', () => {
  const r = dice(4711), n = { split: 0, cut: 0, holes: 0, no: {} as Record<string, number> };
  for (let k = 0; k < 500; k++) {
    let s = star(r); if (k % 10 === 0) s = U; else if (k % 10 === 1) s = ring; if (wrongForm(s, SIZE)) continue;
    for (let i = 0; i < k % 3; i++) { const c: Spot = [0.2 + r() * 0.6, 0.2 + r() * 0.6], h: Spot[] = [[c[0], c[1]], [c[0] + 0.05, c[1]], [c[0] + 0.02, c[1] + 0.07]], t = holed(s, r() < 0.5 ? h : [...h].reverse()); if (typeof t !== 'string') { s = t; n.holes++; } }
    const p = made(s), lay = { pieces: [p] }, grid = { columns: 1 + Math.floor(r() * 4), rows: 1 + Math.floor(r() * 4), overlap: r() < 0.5 ? 0 : 0.2 }; if (grid.columns * grid.rows < 2) grid.columns = 2;
    const a = trySplit(lay, 'Slice 1', grid, SIZE), b = cutAlong(lay, 'Slice 1', [r(), r()], [r(), r()], SIZE);
    for (const x of [a, b]) if (typeof x === 'string') n.no[x] = (n.no[x] ?? 0) + 1;
    if (typeof a !== 'string') { n.split++; same(`split ${k}`, [p], piecesOf(a)); } if (typeof b !== 'string') { n.cut++; same(`cut ${k}`, [p], piecesOf(b)); }
  }
  console.log(JSON.stringify(n)); assert.ok(n.split > 300 && n.cut > 200 && n.holes > 50); assert.ok(Object.keys(n.no).every(x => /at most|does not cross|too close/.test(x)));
});
test('a hole stays dark in Split, whichever way round it was drawn, also in older files', () => {
  const box: Spot[] = [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]], h: Spot[] = [[0.42, 0.3], [0.7, 0.35], [0.6, 0.7]];
  for (const s of [holed(box, h) as Spot[], holed(box, [...h].reverse()) as Spot[], oldHole(box, h), oldHole(box, [...h].reverse()), oldHole([[0.1, 0.1], [0.9, 0.1], [0.7, 0.9], [0.1, 0.9]], h)]) for (const [columns, rows] of [[2, 1], [3, 2], [4, 4]] as const) { const p = made(s), x = trySplit({ pieces: [p] }, 'Slice 1', { columns, rows, overlap: 0 }, SIZE); if (typeof x === 'string') assert.match(x, /16 slices at most/); else same(`${columns} x ${rows}`, [p], piecesOf(x)); }
  // One part lies wholly in the hole: there is no slice.
  const big = made(oldHole(box, [[0.2, 0.2], [0.8, 0.2], [0.8, 0.8], [0.2, 0.8]])), nine = trySplit({ pieces: [big] }, 'Slice 1', { columns: 3, rows: 3, overlap: 0 }, SIZE); assert.ok(typeof nine !== 'string'); same('all dark', [big], piecesOf(nine)); assert.equal(piecesOf(nine).length, 8);
});
test('the halves of a U and of a ring can be changed at every point; two arms are two slices', () => {
  const count = (s: Spot[], a: Spot, b: Spot) => { const x = cutAlong({ pieces: [made(s)] }, 'Slice 1', a, b, SIZE); assert.ok(typeof x !== 'string', String(x)); return x.pieces!.length; };
  assert.equal(count(U, [0, 0.4], [1, 0.4]), 3); assert.equal(count(U, [0.45, 0], [0.45, 1]), 2); assert.equal(count(ring, [0, 0.5], [1, 0.5]), 2); assert.equal(count(ring, [0, 0.3], [1, 0.3]), 2);
  let points = 0, stuck = 0;
  for (const s of [U, ring]) for (let k = 0; k < 120; k++) {
    const x = cutAlong({ pieces: [made(s)] }, 'Slice 1', [0.1, 0.25 + 0.5 * ((k * 0.618) % 1)], [0.9, 0.25 + 0.5 * ((k * 0.383) % 1)], SIZE); if (typeof x === 'string') continue;
    for (const p of x.pieces!) { const f = formOf(p), g = handles(f); assert.equal(wrongForm(f, SIZE), null); for (const i of g) { points++; if (!([[3, 0], [-3, 0], [0, 3], [0, -3]] as Spot[]).some(d => { const t = pulled(f, g, i, [f[i]![0] + d[0] / 1920, f[i]![1] + d[1] / 1080]); return !wrongForm(t, SIZE) && withForm(p, t); })) stuck++; } }
  }
  console.log(`${points} points of halves, ${stuck} cannot be moved`); assert.ok(points > 2000); assert.equal(stuck, 0);
  assert.ok(crossing([[0.1, 0.1], [0.6, 0.6], [0.6, 0.1], [0.1, 0.4]]), 'an eight is still one'); assert.equal(across([0, 0.5], [1, 0.5], [0.5, 0.5 + 5e-7], [0.5, 0]), null);
  // Pulled too far, it goes as far as it can.
  const sq: Spot[] = [[0.2, 0.2], [0.6, 0.2], [0.6, 0.6], [0.2, 0.6]], to = reach([0.2, 0.2], [0.9, 0.2], q => !wrongForm(pulled(sq, [0, 1, 2, 3], 0, q), SIZE)); assert.ok(to[0] > 0.55 && !wrongForm(pulled(sq, [0, 1, 2, 3], 0, to), SIZE));
});
test('a shape over a picture with a mask, and points for a slice with one: the dark place stays dark, or it is refused', () => {
  const r = dice(99), n = { form: 0, points: 0, no: 0 }, tri = (): Spot[] => { const x = r() * 0.8, y = r() * 0.8, w = 0.05 + r() * 0.3; return clean([[x, y], [x + w, y + 0.02], [x + w * r(), y + w]]); };
  for (let k = 0; k < 1500; k++) {
    const mask = { polys: Array.from({ length: 1 + k % 3 }, tri), ...k % 5 === 0 && { keep: true as const } }, whole = { name: 'Picture', cornerPin: slant, projMask: mask } as Piece, lay = { mapping: { cornerPin: slant, projMask: mask } }, s = star(r); if (wrongForm(s, SIZE)) continue;
    const f = newForm(lay, 'Picture', s); if (f === null) continue; if (typeof f === 'string') { n.no++; assert.match(f, /^A mask is in the way/); } else { n.form++; same(`form ${k}`, [whole], [f.slice], q => !insideOf(s, q)); }
    const b = newSlice(lay, 'Picture', [0.1, 0.1, 0.8, 0.8])!.slice, d = pointed(b); if (typeof d === 'string') { n.no++; assert.match(d, /^A mask is in the way/); } else { n.points++; same(`points ${k}`, [b], [d]); if (!b.hidden) assert.ok(shapeOf(d)); }
  }
  console.log(JSON.stringify(n)); assert.ok(n.form > 100 && n.points > 100 && n.no > 100);
  assert.ok(apart([[0, 0], [0.4, 0], [0, 0.4]], [[0.5, 0.5], [0.9, 0.5], [0.5, 0.9]])); const sq: Spot[] = [[0.1, 0.1], [0.5, 0.1], [0.5, 0.5], [0.1, 0.5]]; assert.ok(!apart(sq, sq)); assert.ok(!apart(sq, sq.map(([x, y]) => [x + 0.2, y]))); assert.ok(!apart(sq, sq.map(([x, y]) => [x / 4 + 0.2, y / 4 + 0.2])));
});
test('more points than the outputs take are refused, and a rest thinner than a slice can be is left out', () => {
  const n = 196, comb: Spot[] = [[0.05, 0.3], ...Array.from({ length: n }, (_, i): Spot => [0.05 + 0.9 * (i + 0.5) / n, i % 2 ? 0.3 : 0.7]), [0.95, 0.3], [0.95, 0.2], [0.05, 0.2]], p = made(comb.slice(0, MOST_SPOTS)); for (const x of [cutAlong({ pieces: [p] }, 'Slice 1', [0, 0.45], [1, 0.5], SIZE), trySplit({ pieces: [p] }, 'Slice 1', { columns: 1, rows: 2, overlap: 0 }, SIZE)]) if (typeof x === 'string') assert.match(x, /at most/); else same('comb', [p], piecesOf(x));
  const lean: Spot[] = [[0.1, 0.1], [0.5, 0.1], [0.5005, 0.9], [0.1, 0.9]], q = made(lean); for (let c = 1; c < 5; c++) for (let w = 1; w < 5; w++) if (c * w > 1) { const x = trySplit({ pieces: [q] }, 'Slice 1', { columns: c, rows: w, overlap: 0 }, SIZE); assert.ok(typeof x !== 'string'); same(`lean ${c} x ${w}`, [q], piecesOf(x)); }
  assert.equal(loopsOf(ring).length, 2); assert.equal(cutLoops([U], [0, 0.4], [1, 0.4], 1).length + cutLoops([U], [0, 0.4], [1, 0.4], -1).length, 3); assert.deepEqual(ofBox([[0, 0]], [0.1, 0.2, 1, 1]), [[0.1, 0.2]]);
});
