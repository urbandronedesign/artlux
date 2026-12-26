// How large each widget is, by its node. No JSX in here: the tests of the layout read it.
import { isColour } from '@artlux/ix-contracts';
import type { Point, Value } from '@artlux/ix-contracts';
import { FINGER_MM, PUCK_MM, RING_GAP, RING_HALF, SMALLEST } from '../arrange.ts';
import type { Arc, Measure, Measured, Measuring, Open, Sized } from '../element.ts';
import { fitText, LINE, textWidth, wrap } from '../text.ts';
import type { Lines } from '../text.ts';
import { buttonRing, carousel, fitName, INNER, menuMore, PLATE, radialMenu } from './items.ts';
import type { Common } from './items.ts';
import { at, clamp, farthest, near0, nearest, outside } from './round.ts';
import type { Cell } from './round.ts';

/** A value as the visitor reads it. */
export function shownValue(v: number, t: Pick<Sized, 'min' | 'max' | 'unit' | 'digits'>): string {
  // Hours of a day are read as on a clock. In steps of five minutes: under a turning finger the last digit must not flicker.
  if (t.unit === 'h' && t.digits === undefined && t.min! >= 0 && t.max! <= 24 && t.max! - t.min! >= 6) { const m = Math.round(v * 12) * 5; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; }
  const range = t.max! - t.min!, s = v.toFixed(t.digits ?? (range >= 50 ? 0 : range >= 5 ? 1 : 2)), whole = t.digits === undefined && Number.isInteger(t.min) && Number.isInteger(t.max) && Math.abs(v - Math.round(v)) < 0.005 && range >= 2;
  return `${Number(s) === 0 ? (t.digits === undefined ? '0' : (0).toFixed(t.digits)) : whole ? Math.round(v) : s}${t.unit ? (t.unit === 'degrees' ? '°' : ` ${t.unit}`) : ''}`;
}
const num = (v: Value | undefined, or: number) => (typeof v === 'number' ? v : or);
const common = (m: Measuring): Common => { const c = m.input('Colour'); return { tint: isColour(c) ? c : null, off: m.input('Enabled') === false }; };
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

const icon = (v: Value | undefined) => (typeof v === 'string' ? v : 'None');
const menu = (m: Measuring) => { const c = m.set('Channel'); return { ...menuMore(m.set, m.input, common(m)), number: typeof c === 'string' && Object.hasOwn(m.project.channels, c) && m.project.channels[c]!.kind === 'number' }; }, channel = (m: Measuring) => { const c = m.set('Channel'); return typeof c === 'string' && Object.hasOwn(m.project.channels, c) ? { channel: c } : {}; }, size = (m: Measuring) => num(m.set('Size'), 0), begin = (m: Measuring) => Math.max(0, num(m.set('Distance'), 0));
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
export interface CardMore extends Common { title: Lines; body: Lines | null; picture: number; pad: number; centre: boolean }
/** The body is not bold: a line of it holds more. */
const TITLE = 10.6, BODY = 7.8, THIN = 1.1;
/** A written title gets smaller letters, and a third line, before it loses words. The name of a node stays as it was in every project. */
const titled = (written: Value | undefined, name: string, room: number): Lines => { const own = typeof written === 'string' && !!written.trim(), l = wrap(own ? written : name, room, TITLE, 2); return own && l.cut ? fitText(written, TITLE, SMALLEST, 3, () => room) : l; };
const card: Measure = m => {
  const w = Math.max(50, num(m.set('Size'), 104)), pad = 6, file = m.set('File'), picture = typeof file === 'string' && file ? Math.round(w * 0.56) : 0, written = m.input('Text'), title = titled(m.input('Title'), m.node.name || 'Card', w - 2 * pad), body = typeof written === 'string' && written.trim() ? wrap(written, (w - 2 * pad) * THIN, BODY, 7) : null;
  // The picture stands beside the text: wide and low, the card leaves the table to the piece.
  const high = pad * 1.8 + title.lines.length * title.size * LINE + (body ? 2.5 + body.lines.length * BODY * 1.3 : 0);
  return { touch: false, w: w + picture, h: picture ? Math.max(high, picture * 0.9) : high, file: picture ? file as string : null, cut: title.cut || !!body?.cut, more: { ...common(m), title, body, picture, pad, centre: m.set('Align') === 'Centre' } satisfies CardMore };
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
  'artlux/button-ring@1': { kind: 'buttons', measure: m => live(m, { ...channel(m), ...buttonRing({ ...menu(m), icons: each(m, 'Icon', icon) }, size(m), begin(m)) }) },
  'artlux/carousel@1': { kind: 'carousel', measure: m => live(m, { ...channel(m), ...carousel({ ...menu(m), pictures: each(m, 'Picture', v => (typeof v === 'string' && v ? v : null)) }, size(m), begin(m)) }) },
  'artlux/arc-slider@1': { kind: 'arc', measure: arcSlider }, 'artlux/step-ring@1': { kind: 'steps', measure: stepRing }, 'artlux/toggle@1': { kind: 'toggle', measure: toggle }, 'artlux/xy-pad@1': { kind: 'pad', measure: pad },
  'artlux/gauge@1': { kind: 'gauge', measure: meter }, 'artlux/countdown@1': { kind: 'countdown', measure: meter }, 'artlux/badges@1': { kind: 'badges', measure: badges }, 'artlux/card@1': { kind: 'card', measure: card }, 'artlux/arc-label@1': { kind: 'arclabel', measure: arcLabel },
};
