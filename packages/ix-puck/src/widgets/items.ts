// Menus around the puck: where each slice, button or card stands. Pure, so a test can prove that a finger reaches all of them.
import { forThings, itemsOf, itemWords, laterOf, mayOf, thingsIn } from '@artlux/ix-contracts';
import type { Colour, Point, Value } from '@artlux/ix-contracts';
import { BAND_MM, FINGER_MM, LETTERS, SMALLEST } from '../arrange.ts';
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
export interface Common { tint: Colour | null; off: boolean; /** The surface of the chosen one, and of the others. */ pick?: Colour; rest?: Colour; /** How wide the line around a button is, in mm: then it has the colour of the page. */ rim?: number }
/** What the author wants of a ring of round buttons. `d` 0: the usual size. */
export interface RingWish { d: number; mid: number; span: number; turns: boolean; at: 'Under' | 'Inside' | 'Nowhere' }
export interface MenuMore extends Common { items: string[]; /** What one reads, when that is not the items. */ words?: string[]; chosen: string; /** What a tap does with the choice. */ tap?: 'Choose' | 'Choose or let go'; /** Of round buttons: where their words stand, where the ring begins when that is not the whole one from the top, and its radius when it goes round with the puck. */ at?: 'Inside' | 'Nowhere'; home?: Arc | undefined; ring?: number | undefined; /** Its channel takes the place of an item, not its name. */ number?: boolean; icons?: string[]; pictures?: (string | null)[]; /** Of a round button; of a card. */ d?: number; card?: Card; /** Of a radial menu near an edge: two rows. */ rows?: number; /** Of a carousel: how many cards one sees on each side; near an edge fewer. */ sides?: [number, number]; /** Not all are possible now: these are. */ may?: string[]; /** How wide the line around the front one is, in mm, when that is not the usual one. */ front?: number; /** It says that one can turn the puck. */ sign?: boolean; /** Its things came by a list, so they have no outputs of their own. */ listed?: true; /** They stand near the reader, and are read from left to right: the drawing has them the other way round. */ backwards?: true; /** Some are left out: every item in the order of the author, for a channel takes the place in that. */ all?: string[]; /** Possible at another time: these have a small sign, and which. */ later?: string[]; laterSign?: string }
/** Of a carousel. `round`: a disc with its picture. */
export interface Card { w: number; h: number; round?: true }
export const namesOf = (m: MenuMore): string[] => m.words ?? m.items;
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
export const slicesOf = (t: Pick<Thing, 'w' | 'band' | 'arc' | 'more'>): Slice[] => { const m = more<MenuMore>(t), r = t.w / 2, a = t.arc ?? WHOLE; return once(JSON.stringify(['r', m.items, m.words, r, t.band, a, m.rows]), () => radial(namesOf(m), r - t.band!, r + t.band!, a, m.rows).map((s, i) => ({ ...s, item: m.items[i]! }))); };

/** A part of the circle, `span` wide, inside the free one and as near to where the author put it as it can be. */
const into = (free: Arc, span: number, want: number): Arc => (free.span > 359.99 ? { mid: want, span } : { mid: free.mid + clamp(near0(want - free.mid), -(free.span - span) / 2, (free.span - span) / 2), span });
/** What a finger needs across, and a little more: neighbours are pressed by mistake at the edges. */
const ACROSS = 21;

/** `begin`: how far from the middle of the puck the author, or *Add*, has put its near edge. */
export function radialMenu(m: MenuMore, size: number, span: number, begin = 0): Sized {
  const names = namesOf(m), n = names.length, arc = { mid: 0, span }, close = Math.max(INNER, begin);
  // As thin as the names allow: a thin ring looks light, but small letters are not read.
  let thick = size ? clamp(size / 2 - INNER, 20, 90) : 34;
  if (!size) while (thick < 54 && once(JSON.stringify(['w', names, thick, span, close]), () => radial(names, close, close + thick, arc).some(s => s.label.cut || s.label.size < WANTED))) thick += 4;
  const inner = Math.max(close, ACROSS / 2 / Math.sin(Math.min(90, span / n / 2) * Math.PI / 180)), band = thick / 2;
  const cut = (inner: number, a: Arc, deep = thick, rows = 1) => once(JSON.stringify(['c', names, inner, deep, a.span, Math.round(a.mid), rows]), () => radial(names, inner, inner + deep, a, rows).some(s => s.label.cut));
  const letters = (inner: number, a: Arc, deep: number, rows: number) => once(JSON.stringify(['z', names, inner, deep, a.span, Math.round(a.mid), rows]), () => radial(names, inner, inner + deep, a, rows)[0]!.label.size);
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
export interface Spot extends Cell { item: string; /** The circle inside the cell. */ cx: number; cy: number; d: number; label: Label; icon: string; /** Its word stands in the circle too, below the icon. */ within?: true }
const NAME = SMALLEST + 0.8, NAME_AIR = 2.8;
/** A text beside its thing stands on a small plate of its own: a film or a bright picture may play under it. */
export const PLATE = { x: 2.6, y: 1.2 };
/** As narrow as two lines allow: the neighbours can then stand nearer. A single long word gets more room before it is cut. */
const nameOf = (item: string, d: number) => { for (let room = d + 4; ; room += 4) { const l = wrap(item, room, NAME, 2); if (!l.cut || room >= Math.max(54, d + 16)) return l.cut ? fitName(item, NAME, 2, () => room) : l; } };
const signed = (m: MenuMore, i: number): boolean => !!m.icons && m.icons[i] !== 'None';
/** An icon and its word in the same circle: the icon above, the word below it where the circle is still wide. */
const WITHIN = { icon: 0.4, up: 0.17, down: 0.22 };
/** Two short words read better on one line, also when all letters of the ring are then a little smaller: capitals of 4 mm, and never less. */
const ONE_LINE = 6;
const inLower = (s: string, d: number, big: number): Lines => {
  const room = (n: number, z: number) => { const y = d * WITHIN.down + n * LINE * z * 0.43; return y >= d / 2 - 1.5 ? 0 : 2 * Math.sqrt((d / 2 - 1.5) ** 2 - y ** 2); };
  if (/\S\s+\S/.test(s)) { const l = fitText(s, big, ONE_LINE, 1, room); if (!l.cut) return l; }
  return fitName(s, big, 2, room);
};
function cells(m: MenuMore, d: number): { w: number; h: number; name: Lines | null }[] {
  return namesOf(m).map((s, i) => { if (!signed(m, i) || m.at || !s) return { w: d, h: d, name: null }; const name = nameOf(s, d); return { w: Math.max(d, 2 * PLATE.x + Math.max(...name.lines.map(l => textWidth(l, NAME)))), h: d + NAME_AIR + PLATE.y + name.lines.length * LINE * NAME, name }; });
}
/** The names stand below their circles, so the whole cell keeps its distance to its neighbours, to the hand and to the edge. */
function around(m: MenuMore, d: number, inner: number, arc: Arc, fixed?: number): Spot[] {
  const list = cells(m, d), names = namesOf(m), places = angles(m.items.length, arc);
  // The circles stand on one ring, however long their names are: a wreath, and not a heap.
  const cell = (i: number, r: number) => { const { w, h } = list[i]!, p = at(r, places[i]!); return { x: p.x, y: p.y + (h - d) / 2, w, h }; };
  let ring = fixed ?? inner + d / 2;
  while (fixed === undefined && list.some((_, i) => nearest(cell(i, ring)) < inner)) ring += 0.5;
  // One size for all of a kind: those with a word alone, and those with a word below their icon.
  const size = Math.min(...names.flatMap((s, i) => (signed(m, i) ? [] : [inRound(s, d, LETTERS).size]))), lower = m.at === 'Inside' ? Math.min(...names.flatMap((s, i) => (signed(m, i) && s ? [inLower(s, d, LETTERS).size] : []))) : 0;
  return m.items.map((item, i) => {
    const { name } = list[i]!, c = cell(i, ring), cy = c.y - c.h / 2 + d / 2;
    if (!name && signed(m, i)) { const s = m.at === 'Inside' ? names[i]! : ''; return { ...c, item, cx: c.x, cy, d, icon: m.icons![i]!, ...(s && { within: true as const }), label: { ...(s ? inLower(s, d, lower) : { lines: [], size: SMALLEST, cut: false }), x: c.x, y: cy + d * WITHIN.down } }; }
    return { ...c, item, cx: c.x, cy, d, icon: name ? m.icons![i]! : 'None', label: name ? { ...name, x: c.x, y: cy + d / 2 + NAME_AIR + name.lines.length * LINE * NAME / 2 } : { ...inRound(names[i]!, d, size), x: c.x, y: c.y } };
  });
}
/** Eight of them in a corner of the table: half of them behind the others, or a hand would have to reach for the far end. */
function twoRows(m: MenuMore, d: number, inner: number, arc: Arc): Spot[] {
  const first = Math.ceil(m.items.length / 2), some = (a: number, b?: number): MenuMore => ({ ...m, items: m.items.slice(a, b), ...(m.words && { words: m.words.slice(a, b) }), ...(m.icons && { icons: m.icons.slice(a, b) }) }), near = around(some(first), d, inner, arc);
  for (let r = inner + d; ; r += 3) { const l = [...around(some(0, first), d, r, arc), ...near]; if (loose(l, 3) || r > inner + 160) return l; }
}
export const inRound = (s: string, d: number, big: number): Lines => fitName(s, big, 3, (n, z) => 2 * Math.sqrt(Math.max(0, (d / 2 - 2) ** 2 - (n * LINE * z * 0.86 / 2) ** 2)));
const loose = (l: Spot[], gap: number) => l.every((a, i) => l.slice(i + 1).every(b => apart(a, b, gap) || !a.label.lines.length || roundApart(a, b, gap)));
/** Two plain circles may come closer than their boxes. */
const roundApart = (a: Spot, b: Spot, gap: number) => a.icon === 'None' && b.icon === 'None' && Math.hypot(a.x - b.x, a.y - b.y) >= (a.d + b.d) / 2 + gap;
const BUTTON_GAP = 5, /** The designer says so: it is not wrong, but a hand has to reach. */ FAR = 190;
export const spotsOf = (t: Pick<Thing, 'w' | 'band' | 'arc' | 'more'>): Spot[] => { const m = more<MenuMore>(t), a = m.home ?? t.arc ?? WHOLE; return once(JSON.stringify(['b', m.items, m.words, m.icons, m.at, m.ring, m.d, t.w, t.band, a, m.rows]), () => (m.rows ? twoRows(m, m.d!, t.w / 2 - t.band!, a) : around(m, m.d!, t.w / 2 - t.band!, a, m.ring))); };
/** Where the circle of a button stands when the puck is turned by so much on its page, counted from where `spotsOf` says. */
export function shiftOf(t: Pick<Thing, 'w' | 'band' | 'arc' | 'more'>, i: number, turn: number): Point { const m = more<MenuMore>(t), a = angles(m.items.length, m.home ?? WHOLE)[i]!, p = at(m.ring!, a), q = at(m.ring!, a + turn); return { x: q.x - p.x, y: q.y - p.y }; }
/** The small second sign stands on the edge of the circle, up on the right, where no word is. */
export const badgeAt = (s: Spot): { x: number; y: number; r: number } => { const r = Math.max(3.6, s.d * 0.15), k = (s.d / 2 - r * 0.45) * Math.SQRT1_2; return { x: s.cx + k, y: s.cy - k, r }; };
/** How large the icon is, and how far above the middle of its circle. */
export const iconAt = (s: Spot): { size: number; up: number } => (s.within ? { size: s.d * WITHIN.icon, up: s.d * WITHIN.up } : { size: s.d * (s.label.lines.length ? 0.56 : 0.62), up: 0 });
const PLAIN: RingWish = { d: 0, mid: 0, span: 360, turns: false, at: 'Under' };
export function buttonRing(menu: MenuMore, size: number, begin = 0, wish = PLAIN): Sized {
  const own_ = wish.mid !== 0 || wish.span < 359.99, home: Arc | undefined = own_ || wish.turns ? { mid: near0(wish.mid), span: wish.span } : undefined, m: MenuMore = wish.at === 'Under' ? menu : { ...menu, at: wish.at }, names = namesOf(m);
  // An empty list: nothing is drawn, and nothing is in the way.
  if (!m.items.length) { const band = (wish.d || 29) / 2; return { touch: false, w: 0, h: 0, band, from: Math.max(INNER, begin) + band, more: m }; }
  // Under the icon, the words make a button deeper; in it, wider.
  const all = m.icons?.some(i => i !== 'None'), inside = all && wish.at === 'Inside';
  let d = wish.d ? clamp(wish.d, FINGER_MM, 80) : size ? clamp(size / 2 - INNER - (all && !m.at ? 14 : 0), 18, 80) : inside ? 34 : all ? 29 : 27;
  const deep = (inner: number, l: Spot[]) => Math.max(...l.map(farthest)) - inner;
  if (!size && !wish.d) { while (d < 48 && names.some((s, i) => !signed(m, i) && inRound(s, d, LETTERS).cut)) d += 2; while (inside && d < 56 && names.some((s, i) => signed(m, i) && s && inLower(s, d, LETTERS).cut)) d += 2; }
  const made = once(JSON.stringify(['m', m.items, m.words, m.icons, m.at, d, begin, home, wish.turns]), () => {
    // One that goes round needs the room of all its places at once, and one radius for them: it must not breathe while the hand turns.
    const turns = wish.turns ? Array.from({ length: 36 }, (_, k) => k * 10) : [0], a = home ?? WHOLE, every = (inner: number, fixed?: number) => turns.map(q => around(m, d, inner, { mid: a.mid + q, span: a.span }, fixed)), far = (l: Spot[]) => Math.max(...l.map(s => Math.hypot(s.cx, s.cy)));
    const lay = (inner: number) => { const l = every(inner); return wish.turns ? every(inner, Math.max(...l.map(far))) : l; };
    let inner = Math.max(INNER, begin), l = lay(inner);
    while (!l.every(x => loose(x, BUTTON_GAP)) && inner < 320) l = lay(inner += 2);
    // The part of the circle that is really theirs, with the ends of their words.
    const reach = wish.span < 359.99 && !wish.turns ? 2 * Math.max(...l[0]!.flatMap(c => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => Math.abs(near0(angleOf({ x: c.x + p! * c.w / 2, y: c.y + q! * c.h / 2 }) - a.mid))))) + 2 : 360;
    return { inner, depth: Math.max(...l.map(x => deep(inner, x))), cut: l[0]!.some(s => s.label.cut), reach, ring: far(l[0]!) };
  });
  const band = made.depth / 2 + 0.2, own: MenuMore = { ...m, d }, now: MenuMore = { ...own, ...(home && { home }), ...(wish.turns && { ring: made.ring }) }, wide = home && made.reach < 359.99 ? { arc: { mid: home.mid, span: made.reach } } : {};
  return { touch: true, w: size || begin ? 2 * (made.inner + band) : 0, h: 0, band, ...wide, ...(wish.turns && { turns: true as const }), from: made.inner + band, least: d, cut: made.cut, more: now,
    bend: (open, from) => {
      const n = m.items.length, start = from;
      for (const [rows, more] of [[1, 40], [2, 80], [1, 200], [2, 320]] as const) for (let inner = start; inner < start + more; inner += 4) {
        const free = open(inner, inner + 2 * band);
        if (!free || (rows > 1 && n < 5)) continue;
        const span = Math.min(free.span, n * 62, wish.span), a = into(free, span, home?.mid ?? 0), l = once(JSON.stringify(['a', m.items, m.words, m.icons, m.at, d, inner, a, rows]), () => (rows > 1 ? twoRows : around)(m, d, inner, a));
        if (!loose(l, 3)) continue;
        // All corners of all cells in the part of the circle that is on the table.
        const thick = deep(inner, l), room = open(inner, inner + thick);
        if (room && l.every(c => [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([p, q]) => Math.abs(near0(angleOf({ x: c.x + p! * c.w / 2, y: c.y + q! * c.h / 2 }) - room.mid)) <= room.span / 2))) return { w: 2 * inner + thick, band: thick / 2, arc: a, ...(inner + thick > FAR && { hint: 'Far from the puck here: a RadialMenu needs less room' }), ...((rows > 1 || home) && { more: { ...own, ...(rows > 1 && { rows }) } }), ...(wish.turns && { turns: undefined }) };
      }
      return {};
    } };
}

// ── cards that turn with the puck ───────────────────────────────────
export interface CardAt extends Cell { /** 1 in front. */ scale: number; opacity: number; a: number }
/** The row of dots that says which one is in front stands between the hand and the cards. */
const DOTS = 3.2, CARD_IN = INNER + DOTS + 2.5, SMALLER = 0.76;
/** How large the next one is beside the front one, and how far the one after it stands, in steps. Discs may differ more: they carry no words. */
const small = (c: Card) => (c.round ? 0.56 : SMALLER), later = (c: Card) => (c.round ? 0.72 : 0.8);
/** It holds at each card and leans to the next one only near the catch: a hand feels steps. Never past the middle: what looks like the front one is the chosen one. */
export const caught = (b: number): number => Math.sign(b) * Math.min(1, Math.abs(b)) ** 2.6 * 0.45;
/** `d`: how many cards away from the front, also between two while the puck turns. */
export function cardAt(card: Card, inner: number, mid: number, d: number, sides: [number, number], /** Half of all cards: there one leaves on the left and comes in on the right, so nothing is seen. */ turn = Infinity): CardAt {
  const far = Math.abs(d), scale = 1 - (1 - small(card)) * Math.min(1, far) - (card.round ? 0.06 : 0.12) * clamp(far - 1, 0, 1), room = d < 0 ? sides[0] : sides[1];
  const first = stepOf(card, inner), a = mid + Math.sign(d) * (Math.min(1, far) * first + Math.max(0, far - 1) * first * later(card)), c = card.round ? { ...at(inner + card.h / 2, a), w: card.w * scale, h: card.h * scale } : outside(card.w * scale, card.h * scale, a, inner);
  return { ...c, scale, a, opacity: room > 1 ? clamp((Math.min(room + 1, turn) - far) / (Math.min(room + 1, turn) - room), 0, 1) : clamp(2 - far, 0, 1) * clamp(room + 1 - far, 0, 1) };
}
/** The angle from the front card to the next one: as near as it gets without touching it, wherever the front is. */
const stepOf = (card: Card, inner: number): number => once(JSON.stringify(['s', card, inner]), () => { if (card.round) return 2 * Math.asin(Math.min(0.99, (card.w * (1 + small(card)) / 2 + 3) / 2 / (inner + card.h / 2))) * 180 / Math.PI; const reach = Math.hypot(card.w, card.h) / 2, d = inner + card.h / 2; return 2 * Math.asin(Math.min(0.99, (reach * (1 + SMALLER) * 0.86 + 3) / 2 / d)) * 180 / Math.PI; });
export const cardInner = (t: Pick<Thing, 'w' | 'band' | 'more'>): number => t.w / 2 - t.band! + (more<MenuMore>(t).card?.round ? 1 : DOTS + 2.5);
/** The dots go outward with their cards: left behind, they stand among other things. */
export const dotsAt = (t: Pick<Thing, 'w' | 'band' | 'more'>): number => cardInner(t) - DOTS - 0.9;
export function carousel(m: MenuMore, size: number, begin = 0, home: Arc = { mid: 0, span: 0 }, /** 0: the usual one, or as Size makes it. */ wide = 0, round = false): Sized {
  const names = namesOf(m), near = Math.max(INNER, begin), cardIn = near + (round ? 1 : CARD_IN - INNER);
  const pictures = m.pictures?.some(Boolean), k = wide ? clamp(wide / (pictures ? 62 : 60), 0.7, 3) : size ? clamp((size / 2 - CARD_IN) / 44, 0.7, 3) : 1, high = pictures ? Math.max(...names.map(s => cardWords(s, { w: 62 * k, h: 48 * k }, true).lines.length)) : 1, disc = clamp(wide || (size ? size / 2 - near - 1 : 58), FINGER_MM / small({ w: 1, h: 1, round: true }), 200), card: Card = round ? { w: disc, h: disc, round: true } : { w: (pictures ? 62 : 60) * k, h: (pictures ? 48 : 36) * k + (high - 1) * 9 };
  const step = stepOf(card, cardIn), to = (k: number) => step + (k - 1) * step * later(card);
  const depth = round ? 1 + disc : Math.max(...[0, 45, 90].flatMap(mid => [-1, 0, 1].map(d => farthest(cardAt(card, cardIn, mid, d, [1, 1]))))) - near, band = depth / 2 + 0.2;
  // From the front card to its corner, and a card beside it.
  const half = (r: number, s: number) => Math.atan2((round ? card.w : Math.hypot(card.w, card.h)) / 2 * s, r + card.h / 2) * 180 / Math.PI;
  // As many as the wanted part of the circle holds, and never one card in two places.
  let beside = 1; const most = Math.floor((m.items.length - 1) / 2); while (beside < most && to(beside + 1) + half(cardIn, small(card)) <= home.span / 2) beside++;
  const sides: [number, number] = [beside, beside], end = to(beside) + half(cardIn, small(card)), seen = (room: number) => { let n = beside; while (n > 0 && room < to(n) + half(cardIn, small(card)) - 1) n--; return n; };
  return { touch: true, w: size || begin ? 2 * (near + band) : 0, h: 0, band, from: near + band, arc: { mid: home.mid, span: Math.min(360, 2 * end) }, least: Math.min(card.w, card.h) * small(card), cut: names.some((s, i) => (round ? !m.pictures?.[i] && inRound(s, disc, 12).cut : cardWords(s, card, !!pictures).cut)), more: { ...m, card, sides },
    bend: (open, from) => {
      const free = open(from, from + depth);
      if (!free || free.span < 2 * half(cardIn, 1)) return {};
      const mid = into(free, Math.min(free.span, 2 * end), home.mid).mid, l = free.span > 359.99 ? 999 : near0(mid - free.mid) + free.span / 2, r = free.span > 359.99 ? 999 : free.span / 2 - near0(mid - free.mid);
      return { arc: { mid, span: Math.min(2 * end, 2 * Math.max(l, r)) }, more: { ...m, card, sides: [seen(l), seen(r)] } };
    } };
}
/** All cards have the same letters; only a name that does not fit gets smaller ones. */
export const cardLetters = (items: readonly string[], card: { w: number; h: number }): number => once(JSON.stringify(['l', items, card]), () => Math.max(SMALLEST + 1.2, Math.min(12, ...items.map(s => cardWords(s, card, false)).filter(l => !l.cut).map(l => l.size))));
export const cardWords = (s: string, card: { w: number; h: number }, picture: boolean, big = 12): Lines => (picture ? fitName(s, SMALLEST + 0.8, 2, () => card.w - 6) : fitName(s, big, 3, (n, z) => (n * LINE * z > card.h - 6 ? 0 : card.w - 9)));

const list = (v: Value | undefined) => itemsOf(v).items;
export const menuMore = (use: string, set: (n: string) => Value | undefined, input: (n: string) => Value | undefined, common: Common): MenuMore => {
  const things = thingsIn(use, input('Things')), all = things ?? list(set('Items')), every = all.length || things ? all : ['…'], now = input('Chosen'), says = things ? forThings(every, input('Words')).map((w, i) => w ?? every[i]!) : itemWords(every, input('Words')), tap = set('Tap'),
    asks = Object.fromEntries(['Possible', 'Later'].flatMap(k => { const v = input(k); return v === undefined ? [] : [[k, v]]; })), may = mayOf(every, asks), later = laterOf(every, asks), some = may && set('Not Possible') === 'Left out' && may.size < every.length, items = some ? every.filter(s => may.has(s)) : every, words = some ? says.filter((_, i) => may.has(every[i]!)) : says;
  return { ...common, items, ...(words.some((w, i) => w !== items[i]) && { words }), ...((tap === 'Choose' || tap === 'Choose or let go') && { tap }), chosen: typeof now === 'string' ? now : '', ...(some && { all: every }), ...(may && !some && may.size < items.length && { may: [...may] }), ...(later.length && { later }), ...(things && { listed: true as const }) };
};
