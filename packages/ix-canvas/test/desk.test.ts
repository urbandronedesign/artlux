import assert from 'node:assert/strict';
import test from 'node:test';
import { arranged, cleanDesk, covered, DESK, EDGE, heightOf, moved, places, resized, shapeOf, soundDesk, spotOf, TITLE } from '../src/desk.ts';
import type { Desk, Rect, Thing } from '../src/desk.ts';

const table: Thing = { id: 't', ratio: 16 / 9, bar: 40, main: true }, wide = (id: string): Thing => ({ id, ratio: 16 / 9 }), strip = (id: string): Thing => ({ id, lights: 56 });
const hit = (a: Rect, b: Rect) => a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01, near = (a: number, b: number, by = 0.01) => assert.ok(Math.abs(a - b) < by, `${a} is not ${b}`);
const sound = (l: Map<string, Rect>, n: number, W: number, H: number) => { const r = [...l.values()]; assert.equal(r.length, n); for (const a of r) assert.ok(a.x > -0.01 && a.y > -0.01 && a.x + a.w < W + 0.01 && a.y + a.h < H + 0.01 && a.w > 20, JSON.stringify([a, W, H])); r.forEach((a, i) => r.slice(i + 1).forEach(b => assert.ok(!hit(a, b), 'on each other'))); };

test('arranged: all is there, nothing lies on another, the table is the largest', () => {
  const sets: Thing[][] = [[table], [table, wide('a')], [table, wide('a'), wide('b'), strip('s')], [table, { id: 'p', ratio: 9 / 16 }, { id: 'q', ratio: 16 / 10 }, strip('s')], [table, ...'abcde'.split('').map(wide), strip('s'), strip('u')], [wide('a'), wide('b')], [strip('s')], []];
  for (const l of sets) for (const [W, H] of [[1380, 786], [1860, 966], [1100, 786], [1246, 600]] as const) {
    const m = arranged(l, W, H); sound(m, l.length, W, H);
    for (const t of l) near(m.get(t.id)!.h, heightOf(t, m.get(t.id)!.w));
    if (l[0]?.main) for (const t of l) if (t.ratio && !t.main) assert.ok(m.get(t.id)!.w * m.get(t.id)!.h < m.get('t')!.w * m.get('t')!.h, `${t.id} at ${W}`);
  }
  const m = arranged(sets[2]!, 1380, 786); assert.ok(m.get('t')!.w > 700 && m.get('a')!.w > 350 && m.get('t')!.w > m.get('a')!.w * 1.38, 'no giant with crumbs, and no equals');
});
test('low, as in the dock: side by side', () => { const m = arranged([{ id: 't', ratio: 16 / 9, main: true }, wide('a'), wide('b'), { id: 's', lights: 22 }], 1080, 230); sound(m, 4, 1080, 230); assert.ok(m.get('t')!.w > 180, `${m.get('t')!.w}`); near(m.get('a')!.y + m.get('a')!.h / 2, m.get('t')!.y + m.get('t')!.h / 2, 2); });
test('the picture keeps the proportions of its output', () => { near((400 - 2) / (heightOf({ id: 'x', ratio: 1.6 }, 400) - TITLE), 1.6); near((400 - 2 - 2 * EDGE) / (heightOf({ id: 'x', ratio: 1.6, lights: 56 }, 400) - TITLE - 20 - 2 * EDGE), 1.6, 0.05); });
test('the hand: caught, held inside, and by an edge the other side stays', () => {
  const t = wide('a'), r = { x: 100, y: 100, w: 320, h: heightOf(t, 320) }, o = { x: 600, y: 90, w: 300, h: 200 };
  near(moved(t, r, 176, 0, [o], 1000, 800, false).x, 600 - 8 - 320); near(moved(t, r, 176, 0, [o], 1000, 800, true).x, 276); near(moved(t, r, 5000, 5000, [], 1000, 800, true).x, 680); near(moved(t, r, 0, -9, [o], 1000, 800, false).y, 90);
  for (const g of ['e', 's', 'se', 'n', 'w', 'nw', 'ne', 'sw'] as const) for (const d of [[60, 40], [-90, -50], [5000, 5000], [-5000, -5000]] as const) {
    const q = resized(t, r, g, d[0], d[1], [], 1000, 800, true); near(q.h, heightOf(t, q.w)); assert.ok(q.x >= -0.01 && q.y >= -0.01 && q.x + q.w <= 1000.01 && q.y + q.h <= 800.01 && q.w >= 150, `${g} ${JSON.stringify(q)}`);
    if (g.includes('w')) near(q.x + q.w, 420); else near(q.x, 100); if (g.includes('n')) near(q.y + q.h, r.y + r.h); else near(q.y, 100);
  }
});
test('kept: the same place in another area; a new one lies on nothing; small ones are away; the large one fills', () => {
  const l = [table, wide('a')], first = arranged(l, 1400, 800), at = Object.fromEntries([...first].map(([id, r]) => [id, spotOf(r, 1400, 800)])), desk: Desk = { ...DESK, at };
  const same = places(l, desk, 1400, 800); for (const [id, r] of first) for (const k of ['x', 'y', 'w', 'h'] as const) near(same.get(id)![k], r[k]);
  sound(places(l, { ...desk, at: { t: { x: 0, y: 0, w: 0.5 } } }, 1400, 800), 2, 1400, 800);
  const small = places(l, { ...desk, small: ['a'] }, 1400, 800); assert.equal(small.has('a'), false); near(small.get('t')!.x, first.get('t')!.x);
  const big = places(l, { ...desk, big: 'a' }, 1400, 800).get('a')!; near(big.h, 800, 1); near(places(l, desk, 700, 800).get('a')!.w, first.get('a')!.w / 2);
});
test('one window is moved: no other one changes, however small or high it is', () => {
  const tall = (id: string): Thing => ({ id, ratio: 9 / 16 }), sets: Thing[][] = [[table, tall('a'), tall('b'), strip('s')], [table, ...'abcdefg'.split('').map((c, i) => (i % 2 ? tall(c) : wide(c))), strip('s')], [table, { id: 'a', ratio: shapeOf(20) }, { id: 'b', ratio: shapeOf(0.01) }]];
  for (const l of sets) for (const [W, H] of [[1380, 786], [1046, 600], [1000, 200]] as const) {
    const first = places(l, DESK, W, H), at = Object.fromEntries([...first].map(([id, r]) => [id, spotOf(r, W, H)])), next = places(l, { ...DESK, at: { ...at, a: { ...at.a!, x: 0 } } }, W, H);
    for (const [id, r] of first) if (id !== 'a') for (const k of ['x', 'y', 'w', 'h'] as const) near(next.get(id)![k], r[k]);
    for (const t of l) { const r = first.get(t.id)!, q = resized(t, r, 'e', 0, 0, [], W, H, true); near(q.w, r.w); }
  }
});
test('equal screens have equal windows', () => { for (const n of [3, 4, 5, 7]) for (const [W, H] of [[1380, 786], [1046, 600]] as const) { const m = arranged([table, ...'abcdefg'.slice(0, n).split('').map(wide)], W, H); for (const c of 'abcdefg'.slice(1, n)) near(m.get(c)!.w, m.get('a')!.w); } });
test('what was kept: only what is good is taken, and nothing of what is gone', () => {
  for (const v of [undefined, null, 5, 'x']) assert.equal(soundDesk(v), undefined);
  assert.deepEqual(soundDesk([]), DESK); assert.deepEqual(soundDesk({ at: { a: null, b: { x: 0, y: 'a', w: 1 }, c: { x: 0.1, y: 0.2, w: 0.3 }, d: { x: 0, y: 0, w: NaN }, e: 7 }, up: 5, small: ['a', 3, 'a'], lines: {}, big: 9 }), { at: { c: { x: 0.1, y: 0.2, w: 0.3 } }, up: [], small: ['a'], lines: [] });
  const s = { x: 0, y: 0, w: 1 }; assert.deepEqual(cleanDesk({ at: { a: s, 'a line': s, b: s, 'b line': s }, up: ['a', 'b'], small: ['b'], lines: ['b'], big: 'b' }, id => id === 'a'), { at: { a: s, 'a line': s }, up: ['a'], small: [], lines: [] });
});
test('covered: only what is not seen at all', () => {
  const r = (id: string, x: number, y: number, w: number, h: number) => ({ id, x, y, w, h });
  assert.deepEqual([...covered([r('a', 0, 0, 100, 100), r('b', 0, 0, 60, 100), r('c', 50, 0, 60, 100)])], ['a'], 'two together');
  assert.deepEqual([...covered([r('a', 0, 0, 100, 100), r('b', 0, 0, 99, 100)])], []); assert.deepEqual([...covered([r('b', 0, 0, 200, 200), r('a', 10, 10, 20, 20)])], []);
});
