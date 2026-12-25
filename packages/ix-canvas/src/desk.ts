// Where the windows of the outputs stand in their area. Each keeps the proportions of its picture; the strip of lights is long and low. Pure.
import type { Id } from '@artlux/ix-contracts';

export interface Rect { x: number; y: number; w: number; h: number }
/** Parts of the area, 0 to 1: in a smaller one all stays where it was. The height follows from the width. */
export interface Spot { x: number; y: number; w: number }
/** How the author left the windows. Without any `at` they are arranged by themselves. */
export interface Desk { /** By `keyOf`. */ at: Record<string, Spot>; /** The one in front is the last. */ up: Id[]; small: Id[]; /** Strips that show the picture with their line. */ lines: Id[]; big?: Id | undefined }
export const DESK: Desk = { at: {}, up: [], small: [], lines: [] };
/** What stands in a window. `lights`: a strip, and how high its row is at most; `ratio` is then that of the picture over it, or none. */
export interface Thing { id: Id; ratio?: number; lights?: number; /** Pixels beside the picture that are always there, such as a bar. */ bar?: number; /** The table. */ main?: true }
/** A strip with its picture is another shape, and has a place of its own. */
export const keyOf = (t: Thing): string => (t.lights && t.ratio ? `${t.id} line` : t.id);
export const TITLE = 28, GAP = 8, LEAST = 150;
/** Round the picture with the line: its ends stand on the very edge, and are taken whole. */
export const EDGE = 12;
/** Pixels at which an edge is caught. */
const NEAR = 9;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** The shape of its window. What is longer or higher than any real screen stands in black: a line of one pixel cannot be taken by hand. */
export const shapeOf = (ratio: number): number => (ratio > 0 ? clamp(ratio, 0.4, 5) : 1);
const lights = (w: number, most: number) => clamp(w / 24, 20, most);
export const heightOf = (t: Thing, w: number): number => TITLE + (t.ratio ? (t.lights ? (w - 2 - 2 * EDGE) / t.ratio + 2 * EDGE : (w - 2) / t.ratio) : 0) + (t.lights ? lights(w, t.lights) : 0) + (t.bar ?? 0);
/** The width with which it is that high. */
const widthFor = (t: Thing, h: number): number => { let a = 1, b = 20000; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (heightOf(t, m) > h) b = m; else a = m; } return a; };

/** In rows, each as wide as the area, all as large as they can be together. */
function rows(things: readonly Thing[], W: number, H: number): Map<Id, Rect> {
  let best = { rects: new Map<Id, Rect>(), area: -1 };
  const wide = things.map(t => t.ratio ?? 24), all = wide.reduce((a, b) => a + b, 0);
  for (let k = 1; k <= things.length; k++) {
    // As much width in each row, in the order they have.
    const list: Thing[][] = [];
    let sum = 0;
    things.forEach((t, i) => { (list[Math.min(k - 1, Math.floor(((sum + wide[i]! / 2) / all) * k))] ??= []).push(t); sum += wide[i]!; });
    const full = list.filter(Boolean), room = H - GAP * (full.length + 1);
    /** One height for all: equal screens have equal windows. */
    const lay = (h: number) => full.map(row => { const w = row.map(t => widthFor(t, h)); return { row, w, h: Math.max(...row.map((t, i) => heightOf(t, w[i]!))), over: w.reduce((a, b) => a + b, 0) > W - GAP * (row.length + 1) }; });
    let a = TITLE + 4, b = H;
    for (let i = 0; i < 24; i++) { const m = (a + b) / 2; const l = lay(m); if (l.some(r => r.over) || l.reduce((s, r) => s + r.h, 0) > room) b = m; else a = m; }
    const made = lay(a), rects = new Map<Id, Rect>();
    let y = GAP + Math.max(0, (room - made.reduce((s, r) => s + r.h, 0)) / 2), area = 0;
    for (const { row, w, h } of made) {
      let x = (W - w.reduce((s, v) => s + v, 0) - GAP * (row.length - 1)) / 2;
      row.forEach((t, i) => { const r = { x, y, w: w[i]!, h: heightOf(t, w[i]!) }; rects.set(t.id, r); area += r.w * (r.h - TITLE); x += w[i]! + GAP; });
      y += h + GAP;
    }
    if (area > best.area) best = { rects, area };
  }
  return best.rects;
}
/** The table is what the room is about: it is the largest, and the others stand beside it or under it. */
function round(table: Thing, rest: readonly Thing[], W: number, H: number): Map<Id, Rect> | null {
  let best: { rects: Map<Id, Rect>; area: number } | null = null;
  const most = Math.min(W - 2 * GAP, widthFor(table, H - 2 * GAP)), size = (t: Thing, r: Rect) => r.w * (r.h - TITLE - (t.bar ?? 0));
  for (let part = 1; part > 0.3; part -= 0.02) for (const beside of [true, false]) {
    const w = most * part, own: Rect = { x: GAP, y: GAP, w, h: heightOf(table, w) }, from = beside ? w + GAP : 0, down = beside ? 0 : own.h + GAP, bw = W - from, bh = H - down;
    if (bw < 80 || bh < 60) continue;
    const rects = new Map([...rows(rest, bw, bh)].map(([id, r]) => [id, { ...r, x: r.x + from, y: r.y + down }])), areas = rest.map(t => size(t, rects.get(t.id)!)), mine = size(table, own);
    if (areas.some(a => a > mine * 1.05) || [...rects.values()].some(r => r.w < 40)) continue;
    // Beside each other they stand together, in the middle of the area.
    const l = [...rects.values()], x0 = Math.min(...l.map(r => r.x)), x1 = Math.max(...l.map(r => r.x + r.w)), y0 = Math.min(...l.map(r => r.y)), y1 = Math.max(...l.map(r => r.y + r.h));
    const at = beside ? { x: (W - w - GAP - (x1 - x0)) / 2, y: (H - own.h) / 2 } : { x: (W - w) / 2, y: (H - own.h - GAP - (y1 - y0)) / 2 }, by = beside ? { x: at.x + w + GAP - x0, y: 0 } : { x: 0, y: at.y + own.h + GAP - y0 };
    for (const [id, r] of rects) rects.set(id, { ...r, x: r.x + by.x, y: r.y + by.y });
    // Not the sum of the areas: that would be one giant with crumbs round it. And no more than half of the table counts.
    const area = areas.reduce((a, b) => a + Math.sqrt(Math.min(b, mine / 2)), Math.sqrt(mine));
    if (area > (best?.area ?? 0)) best = { rects: rects.set(table.id, { ...own, ...at }), area };
  }
  return best?.rects ?? null;
}
/** Side by side, as large as possible: the pictures, and under them the strips. */
export function arranged(things: readonly Thing[], W: number, H: number): Map<Id, Rect> {
  const low = things.filter(t => !t.ratio), high = things.filter(t => t.ratio);
  if (!low.length) return pictures(things, W, H);
  // One strip in a row if there is height for it, else more.
  let across = 1;
  const one = () => { const w = (W - GAP * (across + 1)) / across; return { w, h: heightOf(low[0]!, w) }; };
  while (across < low.length && Math.ceil(low.length / across) * (one().h + GAP) > H * (high.length ? 0.4 : 1)) across++;
  const { w, h } = one(), top = high.length ? H - Math.ceil(low.length / across) * (h + GAP) : GAP, out = pictures(high, W, top);
  low.forEach((t, i) => out.set(t.id, { x: GAP + (i % across) * (w + GAP), y: top + Math.floor(i / across) * (h + GAP), w, h }));
  return out;
}
const pictures = (l: readonly Thing[], W: number, H: number) => { const table = l.find(t => t.main), rest = l.filter(t => t !== table); return (table && rest.length && round(table, rest, W, H)) || rows(l, W, H); };
export const spotOf = (r: Rect, W: number, H: number): Spot => ({ x: r.x / W, y: r.y / H, w: r.w / W });
/** How small the hand makes it: wide enough for its bar. What is smaller already, because many stand here, may stay so. */
const leastOf = (t: Thing, now: number) => Math.min(now, t.bar ? 220 : LEAST * Math.min(1, Math.max(0.6, t.ratio ?? 1)));
/** All of it stays in the area. It is never made larger here: what was arranged small must not jump because another one is moved. */
export function inside(t: Thing, r: { x: number; y: number; w: number }, W: number, H: number): Rect {
  const w = Math.min(Math.max(24, r.w), W, Math.max(60, widthFor(t, H))), h = heightOf(t, w);
  return { x: clamp(r.x, 0, W - w), y: clamp(r.y, 0, Math.max(0, H - h)), w, h };
}
/** What was kept on this PC may be damaged, or from another version: only what is good is taken. */
export function soundDesk(v: unknown): Desk | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const d = v as Record<string, unknown>, ids = (l: unknown): Id[] => (Array.isArray(l) ? [...new Set(l.filter((x): x is Id => typeof x === 'string'))] : []), part = (x: unknown): x is number => typeof x === 'number' && x >= -1 && x <= 2;
  const at = d.at && typeof d.at === 'object' ? Object.entries(d.at as Record<string, Partial<Spot> | null>).flatMap(([k, s]): [string, Spot][] => (part(s?.x) && part(s.y) && part(s.w) && s.w > 0 ? [[k, { x: s.x, y: s.y, w: s.w }]] : [])) : [];
  return { at: Object.fromEntries(at), up: ids(d.up), small: ids(d.small), lines: ids(d.lines), ...(typeof d.big === 'string' && { big: d.big }) };
}
/** Without those that are gone from the project. */
export function cleanDesk(d: Desk, has: (id: Id) => boolean): Desk {
  return { at: Object.fromEntries(Object.entries(d.at).filter(([k]) => has(k.replace(/ line$/, '')))), up: d.up.filter(has), small: d.small.filter(has), lines: d.lines.filter(has), ...(d.big !== undefined && has(d.big) && { big: d.big }) };
}
/** Every window that is not small. */
export function places(things: readonly Thing[], desk: Desk, W: number, H: number): Map<Id, Rect> {
  const seen = things.filter(t => !desk.small.includes(t.id)), known = seen.filter(t => Object.hasOwn(desk.at, keyOf(t)));
  const out = known.length ? new Map(known.map(t => { const s = desk.at[keyOf(t)]!; return [t.id, inside(t, { x: s.x * W, y: s.y * H, w: s.w * W }, W, H)]; })) : arranged(seen, W, H);
  for (const t of seen) if (!out.has(t.id)) out.set(t.id, free(t, [...out.values()], W, H));
  const big = seen.find(t => t.id === desk.big);
  if (big) { const w = Math.min(W, widthFor(big, H)), h = heightOf(big, w); out.set(big.id, { x: (W - w) / 2, y: (H - h) / 2, w, h }); }
  return out;
}
const hit = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** A new one: where nothing stands, smaller if need be; else over the others, each a little lower. */
function free(t: Thing, others: Rect[], W: number, H: number): Rect {
  for (const part of [0.34, 0.27, 0.2]) { const r = inside(t, { x: 0, y: 0, w: Math.max(240, W * part) }, W, H); for (let y = GAP; y + r.h <= H; y += 20) for (let x = GAP; x + r.w <= W; x += 20) if (!others.some(o => hit({ ...r, x, y }, o))) return { ...r, x, y }; }
  const n = others.length % 8;
  return inside(t, { x: 24 + n * TITLE, y: 24 + n * TITLE, w: W * 0.34 }, W, H);
}
/** Those of which nothing can be seen; `list` goes from the back to the front. */
export function covered(list: readonly (Rect & { id: Id })[]): Set<Id> {
  const out = new Set<Id>();
  list.forEach((r, i) => {
    const over = list.slice(i + 1).filter(o => hit(r, o)), cut = (a: number, b: number, l: number[]) => [a, ...l.filter(v => v > a && v < b), b].sort((x, y) => x - y);
    if (!over.length) return;
    const xs = cut(r.x, r.x + r.w, over.flatMap(o => [o.x, o.x + o.w])), ys = cut(r.y, r.y + r.h, over.flatMap(o => [o.y, o.y + o.h]));
    if (xs.slice(1).every((x, a) => ys.slice(1).every((y, b) => { const mx = (x + xs[a]!) / 2, my = (y + ys[b]!) / 2; return over.some(o => mx > o.x && mx < o.x + o.w && my > o.y && my < o.y + o.h); }))) out.add(r.id);
  });
  return out;
}
const caught = (v: number, to: number[]) => { const n = to.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a), Infinity); return Math.abs(n - v) < NEAR ? n : v; };
/** Under the hand: caught by the edges of the area and of the others. `loose`: by nothing. */
export function moved(t: Thing, r: Rect, dx: number, dy: number, others: readonly Rect[], W: number, H: number, loose: boolean): Rect {
  const x = r.x + dx, y = r.y + dy;
  if (loose) return inside(t, { x, y, w: r.w }, W, H);
  return inside(t, { x: caught(x, [GAP, W - r.w - GAP, ...others.flatMap(o => [o.x, o.x + o.w - r.w, o.x + o.w + GAP, o.x - r.w - GAP])]), y: caught(y, [GAP, H - r.h - GAP, ...others.flatMap(o => [o.y, o.y + o.h - r.h, o.y + o.h + GAP, o.y - r.h - GAP])]), w: r.w }, W, H);
}
export const GRIPS = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'] as const;
export type Grip = (typeof GRIPS)[number];
/** By an edge or a corner: the other side stays, and so do the proportions. */
export function resized(t: Thing, r: Rect, grip: Grip, dx: number, dy: number, others: readonly Rect[], W: number, H: number, loose: boolean): Rect {
  const left = grip.includes('w'), top = grip.includes('n'), right = r.x + r.w, bottom = r.y + r.h, over = others.flatMap(o => [o.x, o.x + o.w]);
  let across = left ? r.w - dx : grip.includes('e') ? r.w + dx : -Infinity;
  if (across > 0 && !loose) across = left ? right - caught(right - across, [GAP, ...over.flatMap(v => [v, v + GAP])]) : caught(r.x + across, [W - GAP, ...over.flatMap(v => [v, v - GAP])]) - r.x;
  const down = top || grip.includes('s') ? widthFor(t, r.h + (top ? -dy : dy)) : -Infinity;
  // At a corner the way that the hand went further.
  const wish = across === -Infinity || (down !== -Infinity && Math.abs(down - r.w) > Math.abs(across - r.w)) ? down : across, w = clamp(wish, leastOf(t, r.w), Math.min(left ? right : W - r.x, widthFor(t, top ? bottom : H - r.y))), h = heightOf(t, w);
  return { x: left ? right - w : r.x, y: top ? bottom - h : r.y, w, h };
}
