// Menus around the puck: where each slice, button or card stands. Pure, so a test can prove that a finger reaches all of them.
import { itemsOf } from '@artlux/ix-contracts';
import type { Colour, Value } from '@artlux/ix-contracts';
import { BAND_MM, LETTERS, SMALLEST } from '../arrange.ts';
import type { Arc, Sized, Thing } from '../element.ts';
import { fitText, LINE, textWidth, wrap } from '../text.ts';
import type { Lines } from '../text.ts';
import { angleOf, angles, apart, at, clamp, farthest, near0, nearest, outside, roomIn } from './round.ts';
import type { Cell, Sector } from './round.ts';

/** The first free millimetre after the hand. */
export const INNER = BAND_MM + 1;
/** Air between two slices, their corners, and from a text to the border of its slice. */
export const SLICE_GAP = 3, CORNER = 3.2, TEXT_AIR = 3;
const WHOLE: Arc = { mid: 0, span: 360 };

/** What the drawings of all widgets share. `tint`: the author gave it a colour of its own. */
export interface Common { tint: Colour | null; off: boolean }
export interface MenuMore extends Common { items: string[]; chosen: string; /** Its channel takes the place of an item, not its name. */ number?: boolean; icons?: string[]; pictures?: (string | null)[]; /** Of a round button; of a card. */ d?: number; card?: { w: number; h: number }; /** Of a radial menu near an edge: two rows. */ rows?: number; /** Of a carousel near an edge: how many cards one sees on each side. */ sides?: [number, number] }
export const more = <T extends Common>(t: Pick<Sized, 'more'>): T => t.more as T;

export interface Label extends Lines { x: number; y: number }
export interface Slice extends Sector { item: string; label: Label }
/** As large as it fits, and never under SMALLEST. A word that is too long even then is broken over the lines, and `cut` stays true: the visitor can read it, and the designer warns. */
export function fitName(text: string, big: number, most: number, room: (lines: number, size: number) => number): Lines {
  const l = fitText(text, big, SMALLEST, most, room);
  if (l.cut) for (let n = 2; n <= most; n++) {
    const w = room(n, SMALLEST), b = w > 3 * SMALLEST ? wrap(text.split(/\s+/).map(s => broken(s, w)).join(' '), w, SMALLEST, n) : null;
    if (b && !b.cut) return { ...b, cut: true };
  }
  return l;
}
function broken(word: string, room: number): string {
  const all = word.match(/\P{M}\p{M}*/gu) ?? [];
  if (textWidth(word, SMALLEST) <= room || all.length < 5) return word;
  let n = all.length;
  while (n > 2 && textWidth(`${all.slice(0, n).join('')}-`, SMALLEST) > room) n--;
  // Never one lonely letter on the next line.
  n = Math.min(n, all.length - 3);
  return `${all.slice(0, n).join('')}- ${broken(all.slice(n).join(''), room)}`;
}
/** A visitor stands at the table: the names are as large as the longest one allows, the same for the whole ring. Letters of 16 have capitals of 11 mm, those of 7.2 (SMALLEST) of 5 mm. */
const LARGE = 16, WANTED = 10;
export function radial(items: readonly string[], inner: number, outer: number, arc: Arc, rows = 1): Slice[] {
  const first = rows > 1 ? Math.ceil(items.length / 2) : items.length, half = (outer - inner - SLICE_GAP) / 2;
  // Of two rows the outer one is read first, and has the most room.
  const row = (n: number, from: number, inner: number, outer: number) => { const per = arc.span / n; return angles(n, arc).map((a, i) => {
    const s: Sector = { inner, outer, from: a - per / 2, to: a + per / 2 };
    return { s, a, item: items[from + i]! };
  }); };
  const slices = rows > 1 ? [...row(first, 0, outer - half, outer), ...row(items.length - first, first, inner, inner + half)] : row(first, 0, inner, outer);
  // The middle of its slice is where one looks for a name; in a narrow one there is more room further out.
  const middles = slices.map(({ s, a }) => [0.5, 0.54, 0.58, 0.47].map(f => at(s.inner + (s.outer - s.inner) * f, a)));
  const whole = (i: number, size: number): Label | null => {
    for (const c of middles[i]!) for (let n = 1; n <= 3; n++) { const w = roomIn(slices[i]!.s, c, n, size, TEXT_AIR); if (w <= size) break; const l = wrap(slices[i]!.item, w, size, n); if (!l.cut) return { ...l, ...c }; }
    return null;
  };
  // All have the size of the one with the least room: so each begins with what the others have left. This runs while a puck is carried along an edge.
  let size = LARGE;
  const less = () => size > SMALLEST && !!(size = Math.max(SMALLEST, size * 0.94));
  slices.forEach((_, i) => { while (!whole(i, size) && less()); });
  return slices.map(({ s, item }, i) => {
    const l = whole(i, size), { s: room } = slices[i]!, c = middles[i]![0]!;
    return { ...s, item, label: l ?? { ...fitName(item, size, 3, (n, z) => roomIn(room, c, n, z, TEXT_AIR)), ...c } };
  });
}
const cache = new Map<string, unknown>();
/** The same question comes for each small picture and at each step along an edge. */
function once<T>(key: string, make: () => T): T {
  if (cache.has(key)) return cache.get(key) as T;
  const v = make();
  if (cache.size > 4000) cache.clear();
  cache.set(key, v);
  return v;
}
export const slicesOf = (t: Pick<Thing, 'w' | 'band' | 'arc' | 'more'>): Slice[] => { const m = more<MenuMore>(t), r = t.w / 2, a = t.arc ?? WHOLE; return once(JSON.stringify(['r', m.items, r, t.band, a, m.rows]), () => radial(m.items, r - t.band!, r + t.band!, a, m.rows)); };

/** A part of the circle, `span` wide, inside the free one and as near to where the author put it as it can be. */
const into = (free: Arc, span: number, want: number): Arc => (free.span > 359.99 ? { mid: want, span } : { mid: free.mid + clamp(near0(want - free.mid), -(free.span - span) / 2, (free.span - span) / 2), span });
/** What a finger needs across, and a little more: neighbours are pressed by mistake at the edges. */
const ACROSS = 21;

/** `begin`: how far from the middle of the puck the author, or *Add*, has put its near edge. */
export function radialMenu(m: MenuMore, size: number, span: number, begin = 0): Sized {
  const n = m.items.length, arc = { mid: 0, span }, close = Math.max(INNER, begin);
  // As thin as the names allow: a thin ring looks light, but small letters are not read.
  let thick = size ? clamp(size / 2 - INNER, 20, 90) : 34;
  if (!size) while (thick < 54 && once(JSON.stringify(['w', m.items, thick, span, close]), () => radial(m.items, close, close + thick, arc).some(s => s.label.cut || s.label.size < WANTED))) thick += 4;
  const inner = Math.max(close, ACROSS / 2 / Math.sin(Math.min(90, span / n / 2) * Math.PI / 180)), band = thick / 2;
  const cut = (inner: number, a: Arc, deep = thick, rows = 1) => once(JSON.stringify(['c', m.items, inner, deep, a.span, Math.round(a.mid), rows]), () => radial(m.items, inner, inner + deep, a, rows).some(s => s.label.cut));
  const letters = (inner: number, a: Arc, deep: number, rows: number) => once(JSON.stringify(['z', m.items, inner, deep, a.span, Math.round(a.mid), rows]), () => radial(m.items, inner, inner + deep, a, rows)[0]!.label.size);
  return { touch: true, w: size || begin ? 2 * (inner + band) : 0, h: 0, band, from: inner + band, ...(span < 359.99 && { arc }), least: Math.min(thick, 2 * inner * Math.sin(Math.min(90, span / n / 2) * Math.PI / 180) - SLICE_GAP), cut: cut(inner, arc), more: m,
    bend: (open, from) => {
      let best: Partial<Sized> | null = null, big = 0;
      // Less of the circle is on the table: the slices get deeper, then the circle gets wider. Two rows before a hand has to reach for it.
      const one = (i: number, rows: number, deep: number): Partial<Sized> | null => {
        const free = open(i, i + deep), across = (r: number, count: number) => 2 * r * Math.sin(part / count / 2 * Math.PI / 180);
        if (!free) return null;
        const part = Math.min(span, free.span, Math.max(60, n * 80)), chord = rows > 1 ? Math.min(across(i, Math.floor(n / 2)), across(i + deep / 2, Math.ceil(n / 2))) : across(i, n);
        if (chord < ACROSS) return null;
        const a = into(free, part, 0), now = { w: 2 * i + deep, band: deep / 2, arc: a, cut: cut(i, a, deep, rows), least: Math.min(rows > 1 ? deep / 2 - SLICE_GAP : deep, chord - SLICE_GAP), more: { ...m, rows } };
        // All names whole comes first, then their size: a deeper ring is taken for letters that are read.
        const z = now.cut ? 1 : letters(i, a, deep, rows);
        if (!best || z > big + 0.4) { best = now; big = z; }
        return z >= WANTED - 1 ? now : null;
      };
      const start = Math.max(from, INNER), deeper = size ? [0] : [0, 8, 16];
      for (let i = start; i < start + 30; i += 5) { for (const d of deeper) { const now = one(i, 1, thick + d); if (now) return now; } if (big > 1) return best!; }
      if (n > 3) for (let i = start; i < start + 60; i += 5) for (const deep of [52, 62, 74, 86, 98]) { const now = one(i, 2, deep); if (now) return now; if (big > 1) return best!; }
      for (let i = start + 30; i < start + 130; i += 5) { const now = one(i, 1, thick); if (now) return now; if (big > 1) return best!; }
      return best ?? {};
    } };
}

// ── round buttons on a ring ─────────────────────────────────────────
export interface Spot extends Cell { item: string; /** The circle inside the cell. */ cx: number; cy: number; d: number; label: Label; icon: string }
const NAME = SMALLEST + 0.8, NAME_AIR = 2.8;
/** A text beside its thing stands on a small plate of its own: a film or a bright picture may play under it. */
export const PLATE = { x: 2.6, y: 1.2 };
/** As narrow as two lines allow: the neighbours can then stand nearer. A single long word gets more room before it is cut. */
const nameOf = (item: string, d: number) => { for (let room = d + 4; ; room += 4) { const l = wrap(item, room, NAME, 2); if (!l.cut || room >= Math.max(54, d + 16)) return l.cut ? fitName(item, NAME, 2, () => room) : l; } };
function cells(m: MenuMore, d: number): { w: number; h: number; name: Lines | null }[] {
  return m.items.map((s, i) => { if (!m.icons || m.icons[i] === 'None') return { w: d, h: d, name: null }; const name = nameOf(s, d); return { w: Math.max(d, 2 * PLATE.x + Math.max(...name.lines.map(l => textWidth(l, NAME)))), h: d + NAME_AIR + PLATE.y + name.lines.length * LINE * NAME, name }; });
}
/** The names stand below their circles, so the whole cell keeps its distance to its neighbours, to the hand and to the edge. */
function around(m: MenuMore, d: number, inner: number, arc: Arc): Spot[] {
  const list = cells(m, d), places = angles(m.items.length, arc);
  // The circles stand on one ring, however long their names are: a wreath, and not a heap.
  const cell = (i: number, r: number) => { const { w, h } = list[i]!, p = at(r, places[i]!); return { x: p.x, y: p.y + (h - d) / 2, w, h }; };
  let ring = inner + d / 2;
  while (list.some((_, i) => nearest(cell(i, ring)) < inner)) ring += 0.5;
  const plain = m.items.flatMap((s, i) => (list[i]!.name ? [] : [inRound(s, d, LETTERS)])), size = Math.min(...plain.map(l => l.size));
  return m.items.map((item, i) => {
    const { name } = list[i]!, c = cell(i, ring), cy = c.y - c.h / 2 + d / 2;
    return { ...c, item, cx: c.x, cy, d, icon: name ? m.icons![i]! : 'None', label: name ? { ...name, x: c.x, y: cy + d / 2 + NAME_AIR + name.lines.length * LINE * NAME / 2 } : { ...inRound(item, d, size), x: c.x, y: c.y } };
  });
}
/** Eight of them in a corner of the table: half of them behind the others, or a hand would have to reach for the far end. */
function twoRows(m: MenuMore, d: number, inner: number, arc: Arc): Spot[] {
  const first = Math.ceil(m.items.length / 2), some = (a: number, b?: number): MenuMore => ({ ...m, items: m.items.slice(a, b), ...(m.icons && { icons: m.icons.slice(a, b) }) }), near = around(some(first), d, inner, arc);
  for (let r = inner + d; ; r += 3) { const l = [...around(some(0, first), d, r, arc), ...near]; if (loose(l, 3) || r > inner + 160) return l; }
}
const inRound = (s: string, d: number, big: number): Lines => fitName(s, big, 3, (n, z) => 2 * Math.sqrt(Math.max(0, (d / 2 - 2) ** 2 - (n * LINE * z * 0.86 / 2) ** 2)));
const loose = (l: Spot[], gap: number) => l.every((a, i) => l.slice(i + 1).every(b => apart(a, b, gap) || !a.label.lines.length || roundApart(a, b, gap)));
/** Two plain circles may come closer than their boxes. */
const roundApart = (a: Spot, b: Spot, gap: number) => a.icon === 'None' && b.icon === 'None' && Math.hypot(a.x - b.x, a.y - b.y) >= (a.d + b.d) / 2 + gap;
const BUTTON_GAP = 5, /** The designer says so: it is not wrong, but a hand has to reach. */ FAR = 190;
export const spotsOf = (t: Pick<Thing, 'w' | 'band' | 'arc' | 'more'>): Spot[] => { const m = more<MenuMore>(t), a = t.arc ?? WHOLE; return once(JSON.stringify(['b', m.items, m.icons, m.d, t.w, t.band, a, m.rows]), () => (m.rows ? twoRows : around)(m, m.d!, t.w / 2 - t.band!, a)); };
export function buttonRing(m: MenuMore, size: number, begin = 0): Sized {
  const all = m.icons?.some(i => i !== 'None');
  let d = size ? clamp(size / 2 - INNER - (all ? 14 : 0), 18, 80) : all ? 29 : 27;
  const deep = (inner: number, l: Spot[]) => Math.max(...l.map(farthest)) - inner;
  if (!size) while (d < 48 && m.items.some((s, i) => (!m.icons || m.icons[i] === 'None') && inRound(s, d, LETTERS).cut)) d += 2;
  const made = once(JSON.stringify(['m', m.items, m.icons, d, begin]), () => { let inner = Math.max(INNER, begin), l = around(m, d, inner, WHOLE); while (!loose(l, BUTTON_GAP) && inner < 320) l = around(m, d, inner += 2, WHOLE); return { inner, depth: deep(inner, l), cut: l.some(s => s.label.cut) }; });
  const band = made.depth / 2 + 0.2, own = { ...m, d };
  return { touch: true, w: size || begin ? 2 * (made.inner + band) : 0, h: 0, band, from: made.inner + band, least: d, cut: made.cut, more: own,
    bend: (open, from) => {
      const n = m.items.length, start = from;
      for (const [rows, more] of [[1, 40], [2, 80], [1, 200], [2, 320]] as const) for (let inner = start; inner < start + more; inner += 4) {
        const free = open(inner, inner + 2 * band);
        if (!free || (rows > 1 && n < 5)) continue;
        const span = Math.min(free.span, n * 62), a = into(free, span, 0), l = once(JSON.stringify(['a', m.items, m.icons, d, inner, a, rows]), () => (rows > 1 ? twoRows : around)(m, d, inner, a));
        if (!loose(l, 3)) continue;
        // All corners of all cells in the part of the circle that is on the table.
        const thick = deep(inner, l), room = open(inner, inner + thick);
        if (room && l.every(c => [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([p, q]) => Math.abs(near0(angleOf({ x: c.x + p! * c.w / 2, y: c.y + q! * c.h / 2 }) - room.mid)) <= room.span / 2))) return { w: 2 * inner + thick, band: thick / 2, arc: a, ...(inner + thick > FAR && { hint: 'Far from the puck here: a RadialMenu needs less room' }), ...(rows > 1 && { more: { ...own, rows } }) };
      }
      return {};
    } };
}

// ── cards that turn with the puck ───────────────────────────────────
export interface CardAt extends Cell { /** 1 in front. */ scale: number; opacity: number; a: number }
/** The row of dots that says which one is in front stands between the hand and the cards. */
const DOTS = 3.2, CARD_IN = INNER + DOTS + 2.5, SMALLER = 0.76;
/** `d`: how many cards away from the front, also between two while the puck turns. */
export function cardAt(card: { w: number; h: number }, inner: number, mid: number, d: number, sides: [number, number]): CardAt {
  const far = Math.abs(d), scale = 1 - (1 - SMALLER) * Math.min(1, far) - 0.12 * clamp(far - 1, 0, 1), room = d < 0 ? sides[0] : sides[1];
  const first = stepOf(card, inner), a = mid + Math.sign(d) * (Math.min(1, far) * first + Math.max(0, far - 1) * first * 0.8), c = outside(card.w * scale, card.h * scale, a, inner);
  return { ...c, scale, a, opacity: clamp(2 - far, 0, 1) * clamp(room + 1 - far, 0, 1) };
}
/** The angle from the front card to the next one: as near as it gets without touching it, wherever the front is. */
const stepOf = (card: { w: number; h: number }, inner: number): number => once(JSON.stringify(['s', card, inner]), () => { const reach = Math.hypot(card.w, card.h) / 2, d = inner + card.h / 2; return 2 * Math.asin(Math.min(0.99, (reach * (1 + SMALLER) * 0.86 + 3) / 2 / d)) * 180 / Math.PI; });
export const cardInner = (t: Pick<Thing, 'w' | 'band'>): number => t.w / 2 - t.band! + DOTS + 2.5;
/** The dots go outward with their cards: left behind, they stand among other things. */
export const dotsAt = (t: Pick<Thing, 'w' | 'band'>): number => cardInner(t) - DOTS - 0.9;
export function carousel(m: MenuMore, size: number, begin = 0): Sized {
  const near = Math.max(INNER, begin), cardIn = near + CARD_IN - INNER;
  const pictures = m.pictures?.some(Boolean), k = size ? clamp((size / 2 - CARD_IN) / 44, 0.7, 3) : 1, high = pictures ? Math.max(...m.items.map(s => cardWords(s, { w: 62 * k, h: 48 * k }, true).lines.length)) : 1, card = { w: (pictures ? 62 : 60) * k, h: (pictures ? 48 : 36) * k + (high - 1) * 9 };
  const step = stepOf(card, cardIn), sides: [number, number] = [1, 1];
  const depth = Math.max(...[0, 45, 90].flatMap(mid => [-1, 0, 1].map(d => farthest(cardAt(card, cardIn, mid, d, sides))))) - near, band = depth / 2 + 0.2;
  // From the front card to its corner, and a card beside it.
  const half = (r: number, s: number) => Math.atan2(Math.hypot(card.w, card.h) / 2 * s, r + card.h / 2) * 180 / Math.PI, end = step + half(cardIn, SMALLER);
  return { touch: true, w: size || begin ? 2 * (near + band) : 0, h: 0, band, from: near + band, arc: { mid: 0, span: 2 * end }, least: Math.min(card.w, card.h) * SMALLER, cut: m.items.some(s => cardWords(s, card, !!pictures).cut), more: { ...m, card, sides },
    bend: (open, from) => {
      const free = open(from, from + depth);
      if (!free || free.span < 2 * half(cardIn, 1)) return {};
      const mid = into(free, Math.min(free.span, 2 * end), 0).mid, l = free.span > 359.99 ? 999 : near0(mid - free.mid) + free.span / 2, r = free.span > 359.99 ? 999 : free.span / 2 - near0(mid - free.mid);
      return { arc: { mid, span: Math.min(2 * end, 2 * Math.max(l, r)) }, more: { ...m, card, sides: [l >= end - 1 ? 1 : 0, r >= end - 1 ? 1 : 0] } };
    } };
}
/** All cards have the same letters; only a name that does not fit gets smaller ones. */
export const cardLetters = (items: readonly string[], card: { w: number; h: number }): number => once(JSON.stringify(['l', items, card]), () => Math.max(SMALLEST + 1.2, Math.min(12, ...items.map(s => cardWords(s, card, false)).filter(l => !l.cut).map(l => l.size))));
export const cardWords = (s: string, card: { w: number; h: number }, picture: boolean, big = 12): Lines => (picture ? fitName(s, SMALLEST + 0.8, 2, () => card.w - 6) : fitName(s, big, 3, (n, z) => (n * LINE * z > card.h - 6 ? 0 : card.w - 9)));

const list = (v: Value | undefined) => itemsOf(v).items;
export const menuMore = (set: (n: string) => Value | undefined, input: (n: string) => Value | undefined, common: Common): MenuMore => { const items = list(set('Items')), now = input('Chosen'); return { ...common, items: items.length ? items : ['…'], chosen: typeof now === 'string' ? now : '' }; };
