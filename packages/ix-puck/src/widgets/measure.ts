// How large each widget is, by its node. No JSX in here: the tests of the layout read it.
import { CARD_SIDES, forThings, ICONS, isColour, marksOf, PLAYS, WORDS_AT } from '@artlux/ix-contracts';
import type { Point, Value } from '@artlux/ix-contracts';
import { FINGER_MM, PUCK_MM, RING_GAP, RING_HALF, SMALLEST } from '../arrange.ts';
import type { Arc, Measure, Measured, Measuring, Open, Sized } from '../element.ts';
import { fitText, LINE, textWidth, wrap } from '../text.ts';
import type { Lines } from '../text.ts';
import { buttonRing, carousel, fitName, INNER, menuMore, PLATE, radialMenu } from './items.ts';
import type { Common, MenuMore, RingWish } from './items.ts';
import { apart, at, clamp, farthest, near0, nearest, outside } from './round.ts';
import type { Cell } from './round.ts';

/** A value as the visitor reads it. */
export function shownValue(v: number, t: Pick<Sized, 'min' | 'max' | 'unit' | 'digits'>): string {
  // Hours of a day are read as on a clock. In steps of five minutes: under a turning finger the last digit must not flicker.
  if (t.unit === 'h' && t.digits === undefined && t.min! >= 0 && t.max! <= 24 && t.max! - t.min! >= 6) { const m = Math.round(v * 12) * 5; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; }
  const range = t.max! - t.min!, s = v.toFixed(t.digits ?? (range >= 50 ? 0 : range >= 5 ? 1 : 2)), whole = t.digits === undefined && Number.isInteger(t.min) && Number.isInteger(t.max) && Math.abs(v - Math.round(v)) < 0.005 && range >= 2;
  return `${Number(s) === 0 ? (t.digits === undefined ? '0' : (0).toFixed(t.digits)) : whole ? Math.round(v) : s}${t.unit ? (t.unit === 'degrees' ? '°' : ` ${t.unit}`) : ''}`;
}
const num = (v: Value | undefined, or: number) => (typeof v === 'number' ? v : or);
const rimOf = (m: Measuring) => clamp(num(m.set('Rim'), 0), 0, 6);
const common = (m: Measuring): Common => { const [c, pick, rest] = ['Colour', 'Chosen Colour', 'Button Colour'].map(k => { const v = m.input(k); return isColour(v) ? v : null; }) as [Common['tint'], Common['tint'], Common['tint']]; const rim = m.node.use === 'artlux/carousel@1' ? 0 : rimOf(m); return { tint: c, off: m.input('Enabled') === false, ...(pick && { pick }), ...(rest && { rest }), ...(rim && { rim }) }; };
/** The channel it writes, and from where to where. */
function writes({ project, set }: Measuring): Pick<Sized, 'channel' | 'min' | 'max' | 'unit'> {
  const name = set('Channel'), id = typeof name === 'string' && name !== '' ? name : undefined, c = id !== undefined && Object.hasOwn(project.channels, id) ? project.channels[id] : undefined, a = num(set('Min'), 0), b = num(set('Max'), 0), mine = a !== 0 || b !== 0;
  const min = mine ? Math.min(a, b) : c?.min ?? 0, max = mine ? Math.max(a, b) : c?.max ?? Math.max(1, min + 1);
  return { ...(id !== undefined && { channel: id }), min, max: max > min ? max : min + 1, ...(c?.unit !== undefined && { unit: c.unit }) };
}
/** `w` of a ring that the author made as wide as this; 0 = the next free one. */
const wide = (size: number, band: number) => (size ? 2 * Math.max(INNER + band, size / 2 - band) : 0);
/** Off, it is not touched at all: a finger on it is a finger on the glass. */
const live = (m: Measuring, s: Sized): Sized => ({ ...s, touch: !common(m).off });

const some = (v: Value | undefined): v is string => typeof v === 'string' && v.trim() !== '';
/** A drawing of the project, the path of one, or a sign of ours. */
const iconOf = (m: Measuring, i: number): string => { const [file, path, sign] = ['Icon File', 'Icon Path', 'Icon'].map(k => m.set(`${k} ${i + 1}`)); return some(file) ? `file:${file}` : some(path) ? `path:${path.trim()}` : some(sign) ? sign : 'None'; };
const signOf = (s: string): string | undefined => ICONS.find(k => k.toLowerCase() === s.trim().toLowerCase()) ?? (/\.svg$/i.test(s) ? `file:${s}` : /^M[\s\d.,-]/i.test(s) ? `path:${s}` : undefined);
/** Of a list each is written in one text: a sign of ours by its name, a drawing of the project, or a path. */
const iconsOf = (m: Measuring): string[] => { const all = menu(m), every = all.all ?? all.items, own = all.listed && forThings(every, m.input('Icons')); return all.items.map(s => { const i = every.indexOf(s), sign = own && own[i]; return own ? (sign && signOf(sign)) || 'None' : iconOf(m, i); }); };
const laterSign = (m: Measuring): string => { const v = m.input('Later Sign'); return (some(v) && signOf(v.trim())) || 'Clock'; };
/** A ring runs clockwise, so under the puck its first button is on the right. A list that comes from a wire is turned round there. */
const readable = (all: MenuMore, w: RingWish): MenuMore => (all.listed && w.span < 359.99 && Math.abs(near0(w.mid)) > 90 ? { ...all, items: [...all.items].reverse(), ...(all.words && { words: [...all.words].reverse() }), icons: [...all.icons!].reverse(), backwards: true, all: all.all ?? all.items } : all);
const among = <T extends string>(l: readonly T[], v: Value | undefined): T => l.find(x => x === v) ?? l[0]!;
const wish = (m: Measuring): RingWish => ({ d: num(m.set('Button Size'), 0), mid: num(m.set('Angle'), 0), span: clamp(num(m.set('Span'), 360), 30, 360), turns: m.set('Turn With Puck') === true, at: among(WORDS_AT, m.set('Words At')) });
const menu = (m: Measuring) => { const c = m.set('Channel'); return { ...menuMore(m.node.use, m.set, m.input, common(m)), number: typeof c === 'string' && Object.hasOwn(m.project.channels, c) && m.project.channels[c]!.kind === 'number' }; }, channel = (m: Measuring) => { const c = m.set('Channel'); return typeof c === 'string' && Object.hasOwn(m.project.channels, c) ? { channel: c } : {}; }, size = (m: Measuring) => num(m.set('Size'), 0), begin = (m: Measuring) => Math.max(0, num(m.set('Distance'), 0));
const each = <T>(m: Measuring, name: string, f: (v: Value | undefined) => T): T[] => menu(m).items.map((_, i) => f(m.set(`${name} ${i + 1}`)));

// ── to set a value ──────────────────────────────────────────────────
/** Its name and, larger, its value stand together outside the middle of its own line, upright: nobody reads around a corner, and with two arcs nobody asks which is which. `widest`: of all its values. */
export interface ArcMore extends Common { from: number; to: number; name: Lines; widest: number }
/** Its line keeps close to the hand; the names may reach further out. */
export const arcTrack = (t: { w: number; band?: number | undefined }) => t.w / 2 - t.band! + RING_HALF;
const ARC_NAME = 52, KNOB_END = 7;
/** A name is read by somebody who stands: 12, and smaller only when it is too long for its place. */
const NAME = 12;
export const ARC_VALUE = 15;
/** On one line of this width. */
const inLine = (text: string, room: number) => fitName(text, NAME, 1, () => room);
/** The box of both, and in it the middle of each. */
export function arcWords(m: Pick<ArcMore, 'from' | 'to' | 'name' | 'widest'>, r: number): { box: Cell; name: number; value: number } {
  const n = m.name.lines.length * LINE * m.name.size, v = ARC_VALUE * 1.02, h = n + v, box = outside(Math.max(m.widest, ...m.name.lines.map(l => textWidth(l, m.name.size))) + 2 * PLATE.x, h + 2 * PLATE.y, (m.from + m.to) / 2, r + RING_HALF + 0.5);
  return { box, name: box.y - h / 2 + n / 2, value: box.y + h / 2 - v / 2 };
}
const arcSlider: Measure = m => {
  const w = writes(m), wish = clamp(num(m.set('Span'), 120), 60, 300), want = near0(num(m.set('Middle'), 90)), s = size(m), whole = fitName(m.text, NAME, 3, () => ARC_NAME), widest = Math.max(...[w.min!, w.max!].map(v => textWidth(shownValue(v, w), ARC_VALUE)));
  const put = (mid: number, r: number, span: number, name = whole) => { const more = { ...common(m), from: mid - span / 2, to: mid + span / 2, name, widest } satisfies ArcMore; return { more, arc: { mid, span: span + 2 * KNOB_END }, far: farthest(arcWords(more, r).box) }; };
  // Beside the puck a long name reaches further than above it. Its ring is as deep as it is where the author wants it.
  const least = s ? Math.max(INNER, s / 2 - 2 * RING_HALF) : INNER, own = put(want, least + RING_HALF, wish), deep = own.far - least, band = deep / 2;
  return live(m, { ...w, touch: true, w: s ? 2 * (least + band) : 0, h: 0, band, least: 2 * RING_HALF, cut: whole.cut, more: own.more, arc: own.arc,
    // As near as possible to where the author wants it. In a corner its line gets shorter, and then its name smaller.
    bend: (open, inner) => {
      const r = inner + RING_HALF; let last: ReturnType<typeof put> | null = null, high = 0;
      for (const big of [NAME, 10, SMALLEST + 0.8]) {
        const small = big < whole.size ? fitName(m.text, big, 3, () => ARC_NAME) : whole; let mid = want, span = wish; high = deep;
        if (last && small === whole) continue;
        let free: Arc | null = null;
        for (let k = 0; k < 5; k++) {
          free = open(inner, inner + high);
          if (!free) break;
          span = clamp(wish, 40, Math.max(40, free.span - 2 * KNOB_END));
          const spare = free.span > 359.99 ? 180 : Math.max(0, free.span - span - 2 * KNOB_END) / 2;
          mid = free.mid + clamp(near0(want - free.mid), -spare, spare); last = put(mid, r, span, small); high = Math.max(2 * RING_HALF, last.far - inner);
        }
        free &&= open(inner, inner + high);
        if (free && last && (free.span > 359.99 || Math.abs(near0(mid - free.mid)) + span / 2 <= free.span / 2 + 0.5)) break;
      }
      return last ? { more: last.more, arc: last.arc, w: 2 * inner + high, band: high / 2 } : {};
    } });
};
/** `from`, `to`: the ends of its line; `words`: the middle of the opening where its name and its value stand. */
export interface StepsMore extends Common { steps: number; from: number; to: number; words: number }
/** Of a ring that is open for its words, near an edge: the words stand at the left end of what is left. */
const opening = (open: Open, inner: number, outer: number, gap: number): { from: number; to: number; words: number; arc: Arc } | null => {
  const f = open(inner, outer);
  if (!f || f.span > 359.99 || f.span < gap + 40) return null;
  const from = f.mid - f.span / 2, air = 6;
  return { words: from + gap / 2, from: from + gap, to: from + f.span - air, arc: { mid: f.mid, span: f.span } };
};
/** In the opening of a ring: on its line, but never nearer to the puck than 12 mm. Beside the puck a wide name therefore stands further out than under it. */
export const inOpening = (w: number, h: number, words: number, r: number): Point => { const c = at(r, words), least = PUCK_MM + 12, away = nearest({ ...c, w, h }); return away >= least ? c : outside(w, h, words, least); };
const stepRing: Measure = m => {
  const s = size(m), steps = clamp(Math.round(num(m.set('Steps'), 5)), 2, 12), all: StepsMore = { ...common(m), steps, words: 180, from: 180 + RING_GAP / 2, to: 540 - RING_GAP / 2 }, name = inLine(m.text, 54);
  return live(m, { ...writes(m), touch: true, w: wide(s, RING_HALF), h: 0, band: RING_HALF, lines: name.lines, letters: name.size, cut: name.cut, more: all,
    // A finger must still find each notch: with less of the circle, a wider one.
    bend: (open, inner) => { for (let i = inner; i < inner + 90; i += 5) { const o = opening(open, i, i + 2 * RING_HALF, RING_GAP * 65 / (i + RING_HALF)); if (o && 2 * (i + RING_HALF) * Math.sin((o.to - o.from) / (steps - 1) / 2 * Math.PI / 180) >= Math.min(16, 280 / steps)) { const { arc, ...ends } = o; return { w: 2 * (i + RING_HALF), arc, more: { ...all, ...ends } }; } } return {}; } });
};
/** A time line. `marks`: as they are written, with their words in lines; `part`: how far along the line. `wide`: of the plate with its name, its value and the sign. */
export interface TimeMore extends Common { from: number; to: number; words: number; marks: { at: number; part: number; lines: string[]; size: number }[]; wide: number; /** Near an edge there may be no room for words. */ bare: boolean; plays: boolean }
const TIME_GAP = 92, TIME_HIGH = 28, MARK_LETTERS = 9, MARK_ROOM = 34;
/** Left of the value. */
export const SIGN_MM = 11;
/** On a line of this radius: the plate, and the words that have room. The ends come first, they say from when to when; then the others, as long as none lies on another. */
export function timeWords(m: TimeMore, r: number): { plate: Cell; labels: { i: number; box: Cell }[]; far: number; left: number } {
  const plate = { ...inOpening(m.wide, TIME_HIGH, m.words, r), w: m.wide, h: TIME_HIGH }, labels: { i: number; box: Cell }[] = [], n = m.marks.length, end = (i: number) => i === 0 || i === n - 1, order = m.marks.map((_, i) => i).filter(i => !m.bare && m.marks[i]!.lines.length).sort((a, b) => Number(end(b)) - Number(end(a)) || a - b);
  for (const i of order) { const l = m.marks[i]!, b = outside(Math.max(...l.lines.map(x => textWidth(x, l.size))) + 2 * PLATE.x, l.lines.length * l.size * LINE + 2 * PLATE.y, m.from + l.part * (m.to - m.from), r + RING_HALF - 1); if ([plate, ...labels.map(x => x.box)].every(o => apart(b, o, 1.2))) labels.push({ i, box: b }); }
  return { plate, labels, far: Math.max(r + RING_HALF, farthest(plate), ...labels.map(l => farthest(l.box))), left: order.length - labels.length };
}
const timeRing: Measure = m => {
  const w = writes(m), s = size(m), name = inLine(m.text, 50), reads = m.input('Reads'), plays = m.set('Plays') !== PLAYS[2]; let cut = name.cut;
  const marks = marksOf(m.input('Marks'), w.min!, w.max!).map(({ at, word }) => { const l = word ? fitName(word, MARK_LETTERS, 2, () => MARK_ROOM) : null; cut ||= !!l?.cut; return { at, part: (at - w.min!) / (w.max! - w.min!), lines: l?.lines ?? [], size: l?.size ?? MARK_LETTERS }; });
  const value = Math.max(24, some(reads) ? textWidth(reads, ARC_VALUE) : Math.max(...[w.min!, w.max!, w.min! + (w.max! - w.min!) * 0.473].map(v => textWidth(shownValue(v, w), ARC_VALUE)))) + (plays ? SIGN_MM + 3 : 0), wide = Math.max(value, textWidth(name.lines[0] ?? '', name.size)) + 2 * PLATE.x + 2;
  const all: TimeMore = { ...common(m), from: 180 + TIME_GAP / 2, to: 540 - TIME_GAP / 2, words: 180, marks, wide, bare: false, plays }, least = s ? Math.max(INNER, s / 2 - 2 * RING_HALF) : INNER, own = timeWords(all, least + RING_HALF), deep = own.far - least;
  const told = (left: number) => ({ hint: left ? `The words of ${left === 1 ? 'one mark' : `${left} marks`} have no room: make them shorter, or the ring larger` : undefined });
  return live(m, { ...w, touch: true, w: s ? 2 * least + deep : 0, h: 0, band: deep / 2, least: 2 * RING_HALF, lines: name.lines, letters: name.size, cut, more: all, ...told(own.left),
    // Near an edge the line is shorter, and its plate stands at its left end; where no words fit, only the line stays.
    bend: (open, inner) => {
      // In a corner there is a quarter of the circle for all of it: then a short line with its words is better than one that runs off the table.
      for (const [bare, long] of [[false, 110], [false, 64], [true, 64], [true, 40]] as const) for (let i = inner; i < inner + 100; i += 5) {
        const r = i + RING_HALF, whole = { ...all, bare }; let far = timeWords(whole, r).far;
        if ((open(i, far)?.span ?? 0) > 359.99) return { more: whole, w: i + far, band: (far - i) / 2 };
        // Beside the puck a wide plate reaches further than under it, and further out the table ends sooner.
        for (let k = 0; k < 4; k++) {
          const o = opening(open, i, far, TIME_GAP * 58 / r); if (!o || o.to - o.from < long) break;
          const { arc, ...ends } = o, bent = { ...whole, ...ends }, l = timeWords(bent, r);
          if (l.far <= far + 0.5) return { arc, more: bent, w: i + far, band: (far - i) / 2 };
          far = l.far;
        }
      }
      return {};
    } });
};
export interface ToggleMore extends Common { track: number; high: number; on: boolean }
const toggle: Measure = m => { const high = Math.max(FINGER_MM, num(m.set('Size'), 20)), track = high * 1.75, letters = clamp(high * 0.46, SMALLEST, 14), l = wrap(m.text, letters * 9, letters, 2); return live(m, { ...writes(m), touch: true, h: high, w: track + 3 + 2 * PLATE.x + Math.max(...l.lines.map(s => textWidth(s, letters))), lines: l.lines, letters, cut: l.cut, more: { ...common(m), track, high, on: m.input('On') === true } satisfies ToggleMore }); };
export interface PadMore extends Common { side: number }
const pad: Measure = m => { const side = Math.max(40, num(m.set('Size'), 60)), l = inLine(m.text, side - 2 * PLATE.x); return live(m, { ...writes(m), touch: true, w: side, h: side + 3 + 2 * PLATE.y + l.size * LINE, lines: l.lines, letters: l.size, cut: l.cut, more: { ...common(m), side } satisfies PadMore }); };

// ── to show ─────────────────────────────────────────────────────────
/** `open`: the middle of the opening where its number stands, in degrees. */
export interface MeterMore extends Common { round: boolean; from: number; to: number; words: number; seconds: number; /** Of a round one: the room under it for its name. */ below: number }
const METER_BAND = 8, ROUND = 46, OPEN = 64;
const meter = (m: Measuring): Sized => {
  const a = num(m.set('Min'), 0), b = num(m.set('Max'), 1), min = Math.min(a, b), max = Math.max(a, b), round = m.set('Look') === 'Round', s = size(m), all: MeterMore = { ...common(m), round, words: 0, from: OPEN / 2, to: 360 - OPEN / 2, seconds: num(m.set('Seconds'), 30), below: 0 };
  const d = Math.max(30, s || ROUND), name = inLine(m.text, round ? Math.max(ROUND, d) - 2 * PLATE.x : 50), base = { touch: false, min, max: max > min ? max : min + 1, more: all, lines: name.lines, letters: name.size, cut: name.cut };
  if (round) { all.below = name.size * LINE + 2 * PLATE.y + 0.4; return { ...base, w: Math.max(d, textWidth(name.lines[0]!, name.size) + 2 * PLATE.x), h: d + all.below }; }
  return { ...base, w: wide(s, METER_BAND), h: 0, band: METER_BAND, bend: (open, inner) => { const o = opening(open, inner, inner + 2 * METER_BAND, OPEN * 64 / (inner + METER_BAND)); if (!o) return {}; const { arc, ...ends } = o; return { arc, more: { ...all, ...ends } }; } };
};
export interface BadgesMore extends Common { of: number; d: number; gap: number }
const badges: Measure = m => { const of = clamp(Math.round(num(m.set('Of'), 4)), 1, 8), d = Math.max(8, num(m.set('Size'), 14)), gap = d * 0.34, l = inLine(m.text, Math.max(60, of * (d + gap))); return { touch: false, w: Math.max(of * (d + gap) - gap, textWidth(l.lines[0]!, l.size) + 2 * PLATE.x), h: d + 3 + 2 * PLATE.y + l.size * LINE, lines: l.lines, letters: l.size, cut: l.cut, more: { ...common(m), of, d, gap } satisfies BadgesMore }; };
export interface CardMore extends Common { title: Lines; body: Lines | null; picture: number; pad: number; centre: boolean; /** Not as the page. */ look?: 'Light' | 'Dark' }
/** The body is not bold: a line of it holds more. */
const TITLE = 10.6, BODY = 7.8, THIN = 1.1;
/** Capitals of IBM Plex Sans are this much of the size of its letters: who writes 10 mm measures 10 mm on the glass. */
const CAPITAL = 0.698;
/** A written title gets smaller letters, and a third line, before it loses words. The name of a node stays as it was in every project. */
const titled = (written: Value | undefined, name: string, room: number, big: number): Lines => { const own = typeof written === 'string' && !!written.trim(), l = wrap(own ? written : name, room, big, 2); return (own || big !== TITLE) && l.cut ? fitText(own ? written : name, big, Math.min(big, SMALLEST), 3, () => room) : l; };
const card: Measure = m => {
  const w = Math.max(50, num(m.set('Size'), 104)), letters = (k: string, usual: number) => { const v = num(m.set(k), 0); return v > 0 ? clamp(v, 2, 40) / CAPITAL : usual; }, big = letters('Title Letters', TITLE), small = letters('Text Letters', BODY), look = m.set('Look'), away = begin(m), want = among(CARD_SIDES, m.set('Side')), pad = 6, file = m.set('File'), picture = typeof file === 'string' && file ? Math.round(w * 0.56) : 0, written = m.input('Text'), title = titled(m.input('Title'), m.node.name || 'Card', w - 2 * pad, big), body = typeof written === 'string' && written.trim() ? wrap(written, (w - 2 * pad) * THIN, small, small === BODY ? 7 : 14) : null;
  // The picture stands beside the text: wide and low, the card leaves the table to the piece.
  const high = pad * 1.8 + title.lines.length * title.size * LINE + (body ? 2.5 + body.lines.length * small * 1.3 : 0);
  return { touch: false, w: w + picture, h: picture ? Math.max(high, picture * 0.9) : high, file: picture ? file as string : null, cut: title.cut || !!body?.cut, ...((want !== 'Automatic' || away > 0) && { side: { want, away } }), more: { ...common(m), ...((look === 'Light' || look === 'Dark') && { look }), title, body, picture, pad, centre: m.set('Align') === 'Centre' } satisfies CardMore };
};
export interface ArcTextMore extends Common { back: boolean }
const arcLabel: Measure = m => {
  // Around half of the puck at most: further round nobody reads. Before it is cut, its letters get smaller.
  const big = Math.max(5, num(m.set('Size'), 10)), near = Math.max(INNER, begin(m)), room = (z: number) => (near + z * 0.62) * Math.PI, letters = Math.max(Math.min(big, SMALLEST), Math.min(big, big * room(big) / Math.max(1, textWidth(m.text, big)))), band = letters * 0.62, back = m.set('Side') === 'Bottom', r = near + band, l = wrap(m.text, room(letters), letters, 1), span = Math.min(330, textWidth(l.lines[0]!, letters) / r * 180 / Math.PI + 6), mid = back ? 180 : 0;
  const all = { ...common(m), back } satisfies ArcTextMore;
  return { touch: false, w: begin(m) ? 2 * r : 0, h: 0, band, lines: l.lines, letters, cut: l.cut, arc: { mid, span }, more: all,
    // Not on the side where the author wants it: then in the middle of what is left, and not around the corner.
    bend: (open, inner) => { const f = open(inner, inner + 2 * band); if (!f || f.span < span) return {}; const near = near0(mid - f.mid), spare = (f.span - span) / 2, a = near0(Math.abs(near) - spare > 45 ? f.mid : f.mid + clamp(near, -spare, spare)); return { arc: { mid: a, span }, more: { ...all, back: Math.abs(a) > 100 } }; } };
};
export const WIDGET_MEASURES: Record<string, Measured> = {
  'artlux/radial-menu@1': { kind: 'radial', measure: m => live(m, { ...channel(m), ...radialMenu(menu(m), size(m), clamp(num(m.set('Span'), 360), 60, 360), begin(m)) }) },
  'artlux/button-ring@1': { kind: 'buttons', measure: m => live(m, { ...channel(m), ...buttonRing(readable({ ...menu(m), icons: iconsOf(m), laterSign: laterSign(m) }, wish(m)), size(m), begin(m), wish(m)) }) },
  'artlux/carousel@1': { kind: 'carousel', measure: m => { const all = menu(m), span = clamp(num(m.set('Span'), 0), 0, 360), mid = near0(num(m.set('Angle'), 0)); return live(m, { ...channel(m), ...carousel({ ...all, ...(m.input('Turn Sign') === true && { sign: true }), ...(rimOf(m) && { front: rimOf(m) }), pictures: all.listed ? forThings(all.items, m.input('Pictures')) : each(m, 'Picture', v => (typeof v === 'string' && v ? v : null)) }, size(m), begin(m), { mid, span }, clamp(num(m.set('Card Size'), 0), 0, 200), m.set('Look') === 'Round') }); } },
  'artlux/arc-slider@1': { kind: 'arc', measure: arcSlider }, 'artlux/step-ring@1': { kind: 'steps', measure: stepRing }, 'artlux/time-ring@1': { kind: 'time', measure: timeRing }, 'artlux/toggle@1': { kind: 'toggle', measure: toggle }, 'artlux/xy-pad@1': { kind: 'pad', measure: pad },
  'artlux/gauge@1': { kind: 'gauge', measure: meter }, 'artlux/countdown@1': { kind: 'countdown', measure: meter }, 'artlux/badges@1': { kind: 'badges', measure: badges }, 'artlux/card@1': { kind: 'card', measure: card }, 'artlux/arc-label@1': { kind: 'arclabel', measure: arcLabel },
};
