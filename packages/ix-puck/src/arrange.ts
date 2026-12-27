// Who touches whom, and where everything goes: the places around the puck, near an edge of the table too. Only numbers; what a thing is, is in layout.ts.
import type { Id, Point } from '@artlux/ix-contracts';
import type { Arc, Open, Table, Thing, Where } from './element.ts';

/** The printed disc is 70 mm wide. */
export const PUCK_MM = 35;
/** Fingers that hold the puck touch the glass up to here: nothing goes there by itself. */
export const BAND_MM = 55;
/** What a finger needs. */
export const FINGER_MM = 18;
/** A visitor stands 50 to 80 cm away. Letters: of this size their capitals are 7 mm high; and never smaller than 5 mm. */
export const LETTERS = 10.1, SMALLEST = 7.2;
/** Between two things that find their place by themselves, and to the edge of the table. */
export const GAP = 5, EDGE = 4;
/** A ring is caught this far on each side of its line. */
export const RING_HALF = 9;
/** The opening of a ring, where its name and its value stand. */
export const RING_GAP = 74;
/** Between two rings, and from the hand to the first one. */
const RING_AIR = 6;

// ── who touches whom ────────────────────────────────────────────────
export interface Box { x: number; y: number; w: number; h: number }
/** It stands around the puck: `w` is twice the radius of its middle line. */
export const isRing = (t: { band?: number | undefined }) => t.band !== undefined;
const near = (b: Box) => Math.hypot(Math.max(0, Math.abs(b.x) - b.w / 2), Math.max(0, Math.abs(b.y) - b.h / 2)), far = (b: Box) => Math.hypot(Math.abs(b.x) + b.w / 2, Math.abs(b.y) + b.h / 2);
const boxes = (a: Box, b: Box, gap: number) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + gap && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + gap;
type Solid = Box & { band?: number | undefined; arc?: Arc | undefined; shape?: string | undefined };
const turnOf = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
/** The angle of a point as seen from the puck: 0 = up, clockwise. */
export const angleOf = (p: Point) => (Math.atan2(p.x, -p.y) * 180 / Math.PI + 360) % 360;
/** `gap`: how much air there must be. A ring is only its band: things may stand inside it, and in the open part of an arc. */
export function touches(a: Solid, b: Solid, gap = 0): boolean {
  if (isRing(a) && isRing(b)) return Math.abs(a.w - b.w) / 2 < a.band! + b.band! + gap && (!a.arc || !b.arc || turnOf(a.arc.mid, b.arc.mid) < (a.arc.span + b.arc.span) / 2 + gap / Math.max(a.w, b.w) * 2 * 180 / Math.PI);
  if (isRing(b)) return touches(b, a, gap);
  if (isRing(a)) {
    const r = a.w / 2, band = a.band! + gap;
    if (!(near(b) < r + band && far(b) > r - band)) return false;
    if (!a.arc) return true;
    // A part of a ring: one of its points lies in the box, or one of the box lies in it.
    const { mid, span } = a.arc, half = span / 2 + gap / r * 180 / Math.PI, wide = { ...b, w: b.w + 2 * gap, h: b.h + 2 * gap };
    for (let q = -half; ; q = Math.min(half, q + 4)) { for (const o of [r - a.band!, r, r + a.band!]) { const p = polar(o, mid + q); if (Math.abs(p.x - b.x) <= wide.w / 2 && Math.abs(p.y - b.y) <= wide.h / 2) return true; } if (q >= half) break; }
    return [{ x: b.x, y: b.y }, ...corners(b)].some(p => Math.abs(Math.hypot(p.x, p.y) - r) < band && turnOf(angleOf(p), mid) < half);
  }
  if (a.shape === 'Round' && b.shape === 'Round') return Math.hypot(a.x - b.x, a.y - b.y) < (a.w + b.w) / 2 + gap;
  return boxes(a, b, gap);
}

/** Rings that ask for no size get the next free one, from the hand outwards. Two arcs that leave each other room share one. */
export function rings(things: Thing[]): Thing[] {
  const put: Thing[] = things.filter(t => isRing(t) && t.w > 0);
  return things.map(t => {
    if (!isRing(t)) return t;
    // As high as it is wide, whoever chose its size.
    if (t.w > 0) return t.h === t.w ? t : { ...t, h: t.w };
    let r = Math.max(t.from ?? 0, BAND_MM + 1 + t.band!), now = { ...t, w: 2 * r, h: 2 * r };
    for (let k = 0; k < 40; k++) { const o = put.find(o => touches(o, now, RING_AIR - 0.01)); if (!o) break; r = Math.max(r + 1, o.w / 2 + o.band! + RING_AIR + t.band!); now = { ...t, w: 2 * r, h: 2 * r }; }
    put.push(now);
    return now;
  });
}

// ── places ──────────────────────────────────────────────────────────
const RAD = Math.PI / 180;
/** 0 = up, clockwise: as the puck turns. */
export const polar = (r: number, degrees: number): Point => ({ x: Math.sin(degrees * RAD) * r, y: -Math.cos(degrees * RAD) * r });
export const turned = (p: Point, degrees: number): Point => { const c = Math.cos(degrees * RAD), s = Math.sin(degrees * RAD); return { x: p.x * c - p.y * s, y: p.x * s + p.y * c }; };
/** The middle of a box in this direction whose nearest point is `r` away: a wide pill at the side stands further out than one above. */
function beside(size: { w: number; h: number }, degrees: number, r: number): Box {
  const u = polar(1, degrees), a = Math.abs(u.x), b = Math.abs(u.y), p = size.w / 2, q = size.h / 2;
  // Its nearest point is on a side, or it is a corner.
  let d = (r + q) / b;
  if (!(a * d <= p)) { d = (r + p) / a; if (!(b * d <= q)) { const m = a * p + b * q; d = m + Math.sqrt(m * m - p * p - q * q + r * r); } }
  return { x: u.x * d, y: u.y * d, w: size.w, h: size.h };
}
const corners = (b: Box): Point[] => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: b.x + i! * b.w / 2, y: b.y + j! * b.h / 2 }));
/** On the table with all its corners, `edge` mm from its end. */
export const inside = (b: Box, where: Where, edge: number) => corners(b).every(c => { const p = turned(c, where.angle), x = where.at.x + p.x, y = where.at.y + p.y; return x >= edge && y >= edge && x <= where.w - edge && y <= where.h - edge && (!where.wall || p.x * where.wall.n.x + p.y * where.wall.n.y <= where.wall.d - edge); });

/** 72 rays: is there table between these two radii? The longest piece that is free. */
const RAYS = 72, DEGREES = 360 / RAYS;
function longest(open: boolean[]): Arc | null {
  if (!open.includes(false)) return { mid: 0, span: 360 };
  let best = 0, end = 0;
  for (let i = 0, run = 0; i < RAYS * 2; i++) { run = open[i % RAYS] ? run + 1 : 0; if (run > best) { best = run; end = i; } }
  if (!best) return null;
  let mid = (end - (best - 1) / 2) * DEGREES;
  // Left stays left, whichever part of the circle is open.
  while (mid > 180) mid -= 360;
  return { mid, span: (best - 1) * DEGREES };
}
const BOXES = ['Row', 'Stack'];
/** Where the places in this group are counted from: a free group may stand in another one. Outside of all: the puck. */
export function origin(things: readonly Thing[], group: Id | undefined): Point {
  let x = 0, y = 0;
  for (let g = things.find(t => t.node === group), k = 0; g?.group?.layout === 'Free' && k < 9; g = things.find(t => t.node === g!.in), k++) { x += g.own.x; y += g.own.y; }
  return { x, y };
}
/** Gives every thing its place. `where` absent: as if the table had no edge, as in the designer. `edge`: air kept there. */
export function arrange(things: Thing[], where?: Where, edge = EDGE): Thing[] {
  const fits = (b: Box) => !where || inside(b, where, edge), done = new Map<Id, Partial<Thing>>();
  const groups = new Map(things.filter(t => t.group).map(t => [t.node, t])), parent = (t: Thing) => (t.in === undefined ? undefined : groups.get(t.in)), layout = (t: Thing | undefined) => t?.group?.layout;
  const inside_ = (g: Thing) => things.filter(t => t.in === g.node && !isRing(t) && (!t.group || BOXES.includes(t.group.layout)));
  // A row and a stack are one box for everybody else.
  const sized = (t: Thing): Thing => {
    if (!t.group || !BOXES.includes(t.group.layout)) return t;
    const l = inside_(t).map(sized), row = t.group.layout === 'Row', sum = (k: 'w' | 'h') => l.reduce((s, c) => s + c[k], 0) + Math.max(0, l.length - 1) * t.group!.gap, most = (k: 'w' | 'h') => Math.max(20, ...l.map(c => c[k]));
    const s = { w: row ? Math.max(20, sum('w')) : most('w'), h: row ? most('h') : Math.max(20, sum('h')) };
    done.set(t.node, s);
    return { ...t, ...s };
  };
  // What finds its place on the page: all but what stands in a row, a stack, a ring or an arc. In *Free* a place is counted from that of the group.
  const page = things.filter(t => { const p = layout(parent(t)); return !isRing(t) && (p === undefined || p === 'Free') && (!t.group || BOXES.includes(t.group.layout)); }).map(t => { const s = sized(t), o = origin(things, t.in); return t.placed ? { ...s, x: s.x + o.x, y: s.y + o.y } : s; });
  const round = things.filter(isRing), chosen = page.filter(t => t.placed), free = page.filter(t => !t.placed);
  const open: Open = (inner, outer) => longest(Array.from({ length: RAYS }, (_, i) => [inner, (inner + outer) / 2, outer].every(r => fits({ ...polar(r, i * DEGREES), w: 0, h: 0 }))));
  // One that changes at an edge may come into the way of another: then the next one begins further out.
  const before: Thing[] = [];
  let changed = false;
  for (const t of round) {
    let own: Partial<Thing> = {}, inner = t.w / 2 - t.band!;
    if (where) for (let k = 0; k < 6; k++) {
      const { w, band, arc } = { ...t, ...own }, { mid, span } = arc ?? { mid: 0, span: 360 };
      let whole = true;
      for (let q = -span / 2; whole && q <= span / 2; q += DEGREES) whole = fits({ ...polar(w / 2 + band!, mid + q), w: 0, h: 0 });
      if (!whole && t.bend) { own = { ...own, ...t.bend(open, inner) }; changed = true; }
      const o = changed && before.find(o => touches(o, { ...t, ...own }, RING_AIR - 1));
      if (!o) break;
      inner = o.w / 2 + o.band! + RING_AIR; own = { w: 2 * (inner + t.band!) };
    }
    const r = (own.w ?? t.w) / 2;
    before.push({ ...t, ...own });
    // The name of a ring turns to the other side when the table ends there.
    if (t.gap !== undefined) { const words = (gap: 0 | 180): Box => ({ ...polar(r, gap), w: t.w * 0.55, h: 18 }); own = { ...own, gap: fits(words(180)) || !fits(words(0)) ? 180 : 0 }; }
    done.set(t.node, { ...own, ...(own.w !== undefined && { h: own.w }) });
  }
  const shift = where && !chosen.every(fits) ? slide(chosen, where, edge) : { x: 0, y: 0 };
  const solid: Solid[] = [...round.map(t => ({ ...t, ...done.get(t.node) })), ...chosen.map(t => ({ ...t, x: t.x + shift.x, y: t.y + shift.y }))], at = (t: Thing, p: Point) => done.set(t.node, { ...done.get(t.node), x: p.x, y: p.y });
  for (const t of chosen) at(t, { x: t.x + shift.x, y: t.y + shift.y });
  for (const g of groups.values()) if (g.group!.layout === 'Ring' || g.group!.layout === 'Arc') { const l = inside_(g).map(sized), put = circle(l, g, solid, fits); put.forEach((b, i) => { at(l[i]!, b); solid.push(b); }); const r = put.length ? Math.max(...put.map(b => Math.hypot(b.x, b.y))) : BAND_MM + 15; done.set(g.node, { x: 0, y: 0, w: 2 * r, h: 2 * r }); }
  // What has a side of its own first: the others go around it.
  const rest = free.filter(t => { const b = t.side && aside(t, solid, fits); if (b) { at(t, b); solid.push(b); } return !b; });
  if (rest.length) share(rest, solid, fits).forEach((b, i) => at(rest[i]!, b));
  const now = (t: Thing): Thing => ({ ...t, ...done.get(t.node) });
  // From the outside in: a stack in a row knows its place only when the row has one.
  const spread = (g: Thing) => {
    const l = inside_(g).map(sized), row = g.group!.layout === 'Row', m = now(g);
    let v = -(row ? m.w : m.h) / 2;
    if (l.length && l.reduce((s, c) => s + (row ? c.w : c.h), 0) < 20) v = -l.reduce((s, c) => s + (row ? c.w : c.h), 0) / 2;
    for (const c of l) { const size = row ? c.w : c.h; at(c, row ? { x: m.x + v + size / 2, y: m.y } : { x: m.x, y: m.y + v + size / 2 }); v += size + g.group!.gap; if (c.group) spread(c); }
  };
  for (const g of groups.values()) if (BOXES.includes(g.group!.layout) && !BOXES.includes(layout(parent(g)) ?? '')) spread(g);
  for (const g of groups.values()) if (g.group!.layout === 'Free') { const l = things.filter(t => t.in === g.node && !isRing(t)).map(now); if (l.length) { const a = Math.min(...l.map(t => t.x - t.w / 2)), b = Math.max(...l.map(t => t.x + t.w / 2)), c = Math.min(...l.map(t => t.y - t.h / 2)), d = Math.max(...l.map(t => t.y + t.h / 2)); done.set(g.node, { x: (a + b) / 2, y: (c + d) / 2, w: b - a, h: d - c }); } else done.set(g.node, { w: 30, h: 30 }); }
  return things.map(now);
}
/** Beside the puck, seen by the reader: the wanted side first, and another one where this one has no room, at an edge or at the line to the other puck. */
const TURNS: Record<NonNullable<Thing['side']>['want'], number[]> = { Automatic: [0, 90, -90, 180], Right: [90, -90, 0, 180], Left: [-90, 90, 0, 180], Above: [0, 90, -90, 180], Below: [180, 90, -90, 0] };
/** How much further out it goes before it takes another side, in mm; and what a step along its side costs. */
const LOYAL = 40, ASIDE = 0.4;
function aside(t: Thing, solid: Solid[], fits: (b: Box) => boolean): Solid | null {
  const { want, away } = t.side!, start = Math.max(BAND_MM + 2, away);
  let best: Solid | null = null, least = Infinity;
  TURNS[want].forEach((a, i) => { for (const off of [0, 12, -12, 24, -24, 36, -36]) for (let r = start; r < start + 200; r += 3) {
    const cost = r + Math.abs(off) * ASIDE + (i && want !== 'Automatic' ? LOYAL : i * 0.1);
    if (cost >= least) break;
    const b: Solid = beside(t, a + off, r);
    if (fits(b) && !solid.some(o => touches(o, b, GAP))) { best = b; least = cost; break; }
  } });
  return best;
}
/** A ring or an arc of things: the same angle between them, in their order. Without a distance as near as they can. When the table ends there, they take the part of the circle that is free. */
function circle(l: Thing[], g: Thing, solid: Solid[], fits: (b: Box) => boolean): Solid[] {
  const { layout, distance, angle, span, gap } = g.group!, n = l.length, step = layout === 'Ring' ? 360 / Math.max(1, n) : n > 1 ? span / (n - 1) : 0, from = layout === 'Ring' ? angle : angle - (step * (n - 1)) / 2;
  const put = (r: number) => l.map((t, i): Solid => ({ ...(distance ? { ...polar(r, from + i * step), w: t.w, h: t.h } : beside(t, from + i * step, r)), ...(t.shape && { shape: t.shape }) })), good = (p: Solid[]) => p.every((b, i) => fits(b) && !solid.some(o => touches(o, b, 1)) && !p.slice(i + 1).some(o => touches(o, b, gap)));
  if (!n) return [];
  if (distance) { const p = put(distance); return p.every(fits) ? p : share(l, solid, fits); }
  for (let r = BAND_MM + 2; r < 200; r += 3) { const p = put(r); if (good(p)) return p; }
  return share(l, solid, fits);
}
/**
 * A page that the author has drawn stays as it was drawn and moves as one piece: first only as far as it must; and when something would
 * then lie under the puck, beside the puck, on the side with the shortest way.
 */
function slide(chosen: Thing[], where: Where, edge: number): Point {
  const all = chosen.flatMap(corners).map(c => turned(c, where.angle)), l = Math.min(...all.map(p => p.x)), r = Math.max(...all.map(p => p.x)), t = Math.min(...all.map(p => p.y)), b = Math.max(...all.map(p => p.y)), { at } = where;
  // Larger than the table: its middle on the middle.
  const back = (lo: number, hi: number, d: number, size: number) => (hi - lo > size - 2 * edge ? (size - lo - hi) / 2 : Math.max(edge - lo, Math.min(size - edge - hi, d)));
  const glass = (dx: number, dy: number): Point => ({ x: back(at.x + l, at.x + r, dx, where.w), y: back(at.y + t, at.y + b, dy, where.h) }), along = (u: Point) => all.map(p => p.x * u.x + p.y * u.y), wall = where.wall;
  // Off the line between two pucks, and then back onto the glass; in a corner once more.
  const into = (dx: number, dy: number): Point => { let d = glass(dx, dy); for (let k = 0; wall && k < 4; k++) { const over = Math.max(...along(wall.n)) + d.x * wall.n.x + d.y * wall.n.y - (wall.d - edge); if (over <= 0.001) break; d = glass(d.x - wall.n.x * over, d.y - wall.n.y * over); } return d; };
  const beyond = (u: Point) => { const s = PUCK_MM + GAP - Math.min(...along(u)); return into(u.x * s, u.y * s); };
  const page = (d: Point) => turned(d, -where.angle), clear = (d: Point) => { const p = page(d); return chosen.every(c => near({ ...c, x: c.x + p.x, y: c.y + p.y }) >= Math.min(PUCK_MM + 2, near(c))); };
  const least = into(0, 0), away = PUCK_MM + GAP;
  if (clear(least)) return page(least);
  const tries = [into(-away - r, 0), into(away - l, 0), into(0, -away - b), into(0, away - t), ...(wall ? [{ x: -wall.n.x, y: -wall.n.y }, { x: wall.n.y, y: -wall.n.x }, { x: -wall.n.y, y: wall.n.x }].map(beyond) : [])].filter(clear).sort((p, q) => Math.hypot(p.x, p.y) - Math.hypot(q.x, q.y));
  return page(tries[0] ?? least);
}
/** From the top to both sides: the hand that holds the puck comes from below, and covers what stands there. */
const FAN = 60;
/** Things without a place share a ring around the puck, as near as they can without touching each other. */
function share(free: { w: number; h: number; shape?: string }[], solid: Solid[], fits: (b: Box) => boolean): Box[] {
  const n = free.length, ok = (b: Solid, others: Solid[]) => fits(b) && others.every(o => !touches(o, b, GAP));
  const largest = { w: Math.max(...free.map(f => f.w)), h: Math.max(...free.map(f => f.h)) };
  const start = BAND_MM + 2, turn = 360 / n;
  for (let r = start; r < start + 90; r += 3) {
    // Where the largest of them would stand on the table: the longest piece of the circle.
    const open = Array.from({ length: RAYS }, (_, i) => fits(beside(largest, i * DEGREES, r)));
    const part = longest(open);
    if (!part) continue;
    const { mid, span } = part;
    const most = span === 360 ? turn : n > 1 ? span / (n - 1) : 0;
    for (const step of most > FAN ? [FAN, Math.min(90, most)] : [most]) {
      const put: Solid[] = [];
      for (let i = 0; i < n; i++) { const b = { ...beside(free[i]!, mid + (i - (n - 1) / 2) * step, r), ...(free[i]!.shape && { shape: free[i]!.shape }) }; if (!ok(b, [...solid, ...put])) break; put.push(b); }
      if (put.length === n) return put;
    }
  }
  // Too many for one ring, or something stands in the way: each one the nearest place that is free, the top first.
  const put: Solid[] = [];
  for (const f of free) {
    let found: Solid | null = null;
    for (let r = start; r < start + 700 && !found; r += 4) for (let i = 0; i < 60 && !found; i++) { const b = { ...beside(f, (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 6, r), ...(f.shape && { shape: f.shape }) }; if (ok(b, [...solid, ...put])) found = b; }
    // Nowhere on this table: then it runs off the edge, but still touches nothing.
    for (let r = start; !found; r += 6) { const b = beside(f, 0, r); if ([...solid, ...put].every(o => !touches(o, b, GAP))) found = b; }
    put.push(found);
  }
  return put;
}

/** How far a page reaches from the middle of the puck. */
export const reach = (things: readonly Thing[]): number => things.reduce((m, t) => (t.group ? m : Math.max(m, isRing(t) ? t.w / 2 + t.band! : far(t))), BAND_MM);

/** How much of the table a page takes, with its puck: a box around what is really there. A card on one side is no circle. */
export function extent(things: readonly Thing[]): { w: number; h: number } {
  let l = -PUCK_MM, r = PUCK_MM, t = -PUCK_MM, b = PUCK_MM;
  const put = (x: number, y: number) => { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); };
  for (const o of things) if (!o.group) {
    if (!isRing(o)) { put(o.x - o.w / 2, o.y - o.h / 2); put(o.x + o.w / 2, o.y + o.h / 2); continue; }
    const { mid, span } = o.arc ?? { mid: 0, span: 360 }, n = Math.ceil(span / 2);
    for (let i = 0; i <= n; i++) { const p = polar(o.w / 2 + o.band!, mid - span / 2 + i * span / n); put(p.x, p.y); }
  }
  return { w: r - l, h: b - t };
}

// ── what would not work under a finger ──────────────────────────────
export interface Doubt { node: Id; text: string; /** It lies where the hand holds the puck. */ hand?: true }
export function doubts(things: readonly Thing[]): Doubt[] {
  const out: Doubt[] = [], seen = things.filter(t => !t.hidden && !t.group);
  seen.forEach((t, i) => {
    const least = t.least ?? (isRing(t) ? 2 * t.band! : Math.min(t.w, t.h));
    if (t.touch && least < FINGER_MM - 0.05) out.push({ node: t.node, text: `Small for a finger: ${Math.round(least)} mm, better ${FINGER_MM}` });
    if (t.touch && (isRing(t) ? t.w / 2 - t.band! < BAND_MM - 1 : near(t) < BAND_MM - 1)) out.push({ node: t.node, hand: true, text: near(t) < PUCK_MM && !isRing(t) ? 'Under the puck' : 'Fingers that hold the puck touch it' });
    else if (!t.touch && !isRing(t) && near(t) < PUCK_MM - 1) out.push({ node: t.node, hand: true, text: 'Under the puck' });
    for (const o of seen.slice(i + 1)) if ((t.touch || o.touch) && touches(t, o, -0.5)) out.push({ node: t.node, text: `Touches ${o.text}` }, { node: o.node, text: `Touches ${t.text}` });
    if (t.hint) out.push({ node: t.node, text: t.hint });
    if (t.cut) out.push({ node: t.node, text: 'Its text is cut: too long for its place' });
    else if (t.kind === 'label' && t.letters < SMALLEST - 0.05) out.push({ node: t.node, text: 'Small letters: hard to read from 60 cm' });
  });
  return out;
}
