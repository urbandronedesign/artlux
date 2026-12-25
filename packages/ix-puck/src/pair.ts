// Two pucks close together: whose page stands where. Only from where the pucks lie and what is on the pages, with no memory, so the designer,
// the simulated table and the real one say the same, and say it again after a restart.
import type { Point } from '@artlux/ix-contracts';
import { arrange, inside, isRing, polar, PUCK_MM, reach, touches, turned } from './arrange.ts';
import type { Table, Thing, Where } from './element.ts';

/** One page: `at` where its puck lies, `angle` how the page is turned. */
export interface Stood { bare: Thing[]; at: Point; angle: number }
/** `waits`: no room for it beside the other one. Its puck keeps its thin line, and the page comes when there is room. */
export interface Placed { things: Thing[]; waits: boolean }

/** To the end of the glass, and to the line between two pages. */
export const AIR = 10;
/** Between a thing and the disc of the other puck. */
const DISC = PUCK_MM + 5, STEP = 10;

const seen = (l: readonly Thing[]) => l.filter(t => !t.group && !t.hidden);
/**
 * The page as the designer shows it, by itself: as on the table, so what is hidden takes no room. That one is there too, for the tree and to be chosen:
 * where it would stand if it were shown.
 */
export function laid(bare: Thing[]): Thing[] {
  const shown = arrange(bare.filter(t => !t.hidden));
  if (shown.length === bare.length) return shown;
  const by = new Map(shown.map(t => [t.node, t]));
  return arrange(bare).map(t => by.get(t.node) ?? t);
}
/** Finer than anybody sees. It takes the last trembling away, for everybody who asks; coarser, a puck on the border of two steps would get another page after a restart. */
const EVERY_MM = 2, EVERY_DEGREES = 2;
const step = (v: number, by: number) => Math.round(v / by) * by;
/** One page by itself: in the middle always the same, near an edge arranged for it. */
function alone(p: Stood, table: Table): Thing[] {
  const free = arrange(p.bare), far = reach(free), { x, y } = p.at;
  return x >= far && y >= far && x <= table.w - far && y <= table.h - far ? free : arrange(p.bare, { ...table, at: p.at, angle: p.angle }, AIR);
}

// ── do they touch? Everything as boxes that are turned, on the table; a ring as many small ones. ──
interface Turned { at: Point; w: number; h: number; angle: number }
function solids(l: readonly Thing[], p: Stood): Turned[] {
  const put = (q: Point, w: number, h: number, more = 0): Turned => { const r = turned(q, p.angle); return { at: { x: p.at.x + r.x, y: p.at.y + r.y }, w, h, angle: p.angle + more }; };
  return seen(l).flatMap(t => {
    if (!isRing(t)) return [put(t, t.w, t.h)];
    const { mid, span } = t.arc ?? { mid: 0, span: 360 }, r = t.w / 2, n = Math.ceil(span / 10);
    return Array.from({ length: n + 1 }, (_, i) => mid - span / 2 + i * span / n).map(a => put(polar(r, a), r * 0.18, t.band! * 2, a));
  });
}
function meet(a: Turned, b: Turned, gap: number): boolean {
  const d = { x: b.at.x - a.at.x, y: b.at.y - a.at.y };
  // Two boxes are apart when one of their four directions shows air between them.
  return [a.angle, a.angle + 90, b.angle, b.angle + 90].every(q => {
    const u = polar(1, q), half = (o: Turned) => { const v = polar(1, o.angle + 90), n = polar(1, o.angle); return Math.abs(u.x * v.x + u.y * v.y) * o.w / 2 + Math.abs(u.x * n.x + u.y * n.y) * o.h / 2; };
    return Math.abs(d.x * u.x + d.y * u.y) < half(a) + half(b) + gap;
  });
}
const disc = (p: Stood): Turned => ({ at: p.at, w: 2 * DISC, h: 2 * DISC, angle: 0 });
/** Something of one page lies on the other, or on its puck. */
export function overlap(a: readonly Thing[], p: Stood, b: readonly Thing[], q: Stood, gap = 0): boolean {
  const l = solids(a, p), m = solids(b, q);
  return l.some(x => m.some(y => meet(x, y, gap)) || meet(x, disc(q), 0)) || m.some(y => meet(y, disc(p), 0));
}

/** How many of its things lie on each other: an author may want that, but it must not get worse. */
const pairs = (l: readonly Thing[]) => { const s = seen(l); return s.reduce((n, t, i) => n + s.slice(i + 1).filter(o => touches(t, o, -0.5)).length, 0); };
/** All of it is on its own side, on the glass, beside its puck. */
function whole(l: readonly Thing[], where: Where, bare: readonly Thing[]): boolean {
  const on = (x: number, y: number, w = 0, h = 0) => inside({ x, y, w, h }, where, 1), under = (o: readonly Thing[]) => seen(o).filter(t => !isRing(t) && Math.hypot(Math.max(0, Math.abs(t.x) - t.w / 2), Math.max(0, Math.abs(t.y) - t.h / 2)) < PUCK_MM).length;
  return seen(l).every(t => {
    if (!isRing(t)) return on(t.x, t.y, t.w, t.h);
    const { mid, span } = t.arc ?? { mid: 0, span: 360 };
    for (let q = -span / 2; q <= span / 2; q += 6) { const p = polar(t.w / 2 + t.band!, mid + q); if (!on(p.x, p.y)) return false; }
    return true;
  }) && pairs(l) <= pairs(bare) && under(l) <= under(bare);
}

/**
 * The pages of all pucks, in the order in which these came. When two would lie on each other, the line halfway between the pucks is an edge
 * for both. If that leaves one of them too little, the line moves: first into the side of the puck that came last. When nothing helps, that page waits.
 */
export function together(pages: readonly Stood[], table: Table): Placed[] {
  const list = pages.map((p): Stood => ({ bare: p.bare.some(t => t.hidden) ? p.bare.filter(t => !t.hidden) : p.bare, at: { x: step(p.at.x, EVERY_MM), y: step(p.at.y, EVERY_MM) }, angle: step(p.angle, EVERY_DEGREES) }));
  const solo = list.map(p => alone(p, table)), out = solo.map((things): Placed => ({ things, waits: false })), [p, q] = list;
  if (!p || !q || !seen(solo[0]!).length || !seen(solo[1]!).length || !overlap(solo[0]!, p, solo[1]!, q, AIR)) return out;
  const dx = q.at.x - p.at.x, dy = q.at.y - p.at.y, far = Math.hypot(dx, dy), n = far > 1 ? { x: dx / far, y: dy / far } : { x: 1, y: 0 }, back = { x: -n.x, y: -n.y };
  const free = list.map(o => arrange(o.bare)), side = (i: 0 | 1, d: number) => { const o = list[i]!, where: Where = { ...table, at: o.at, angle: o.angle, wall: { n: i ? back : n, d } }, things = arrange(o.bare, where, AIR); return whole(things, where, free[i]!) ? things : null; };
  const most = Math.max(0, far / 2 - DISC), ways = [0];
  for (const to of [1, -1]) for (let s = STEP; s <= most; s += STEP) ways.push(to * s);
  for (const s of ways) { const a = side(0, far / 2 + s), b = a && side(1, far / 2 - s); if (a && b) return [{ things: a, waits: false }, { things: b, waits: false }, ...out.slice(2)]; }
  // The one that was there first still keeps clear of the other disc, when it can.
  return [{ things: side(0, far - DISC + AIR) ?? solo[0]!, waits: false }, { things: [], waits: true }, ...out.slice(2)];
}
