// How large the first elements are, and the groups. The widgets are beside them (widgets/measure.ts), through the same door.
import type { Value } from '@artlux/ix-contracts';
import { FINGER_MM, polar, PUCK_MM, RING_GAP, RING_HALF, SMALLEST } from './arrange.ts';
import type { Bend, Grouping, Measure, Measured, Sized } from './element.ts';
import { fitText, LINE, textWidth, wrap } from './text.ts';
import type { Lines } from './text.ts';
import { fitName, PLATE } from './widgets/items.ts';
import { shownValue, WIDGET_MEASURES } from './widgets/measure.ts';

const num = (v: Value | undefined, or: number) => (typeof v === 'number' ? v : or), SLIDER = 90;
/** Smaller than that, a ring would lie under the puck. */
const ringOf = (size: number) => Math.max(PUCK_MM + RING_HALF + 1, size / 2);
/** A pill grows with its text; a long one takes two lines, and only then is it cut. */
function pill(text: string, size: number, big: number) {
  const one = wrap(text, big * 6.5, big, 1);
  if (!one.cut) return one;
  const two = Math.max(SMALLEST, Math.min(big, size * 0.82 / 2 / LINE));
  // As narrow as two lines allow.
  for (let room = two * 4; room <= two * 10; room += two / 2) { const l = wrap(text, room, two, 2); if (!l.cut) return l; }
  return fitText(text, two, SMALLEST, 2, () => two * 10);
}
const button: Measure = ({ text, set, large }) => {
  const size = Math.max(12, num(set('Size'), 22)), s = set('Shape'), shape = s === 'Round' || s === 'Square' ? s : 'Pill', big = Math.max(SMALLEST, Math.min(large, size * 0.46));
  if (shape === 'Pill') { const l = pill(text, size, big); return { touch: true, shape, lines: l.lines, cut: l.cut, letters: l.size, w: Math.max(size, Math.max(...l.lines.map(x => textWidth(x, l.size))) + size * 0.7), h: size }; }
  // The other shapes grow with their text too: letters that nobody reads are worse than a large button.
  for (let s = size; ; s += 2) { const l = fitText(text, Math.min(big, s * 0.46), SMALLEST, 3, (n, z) => (n * LINE * z > s * 0.86 ? 0 : shape === 'Square' ? s * 0.86 : 2 * Math.sqrt(Math.max(0, (s * 0.46) ** 2 - (n * LINE * z / 2) ** 2)))); if (!l.cut || s >= Math.max(size, 80)) return { touch: true, shape, lines: l.lines, cut: l.cut, letters: l.size, w: s, h: s }; }
};
const label: Measure = ({ text, set }) => { const plate = set('Plate') === true, size = Math.max(2, num(set('Size'), 10)), l = wrap(text, Math.max(80, size * 13), size, 4); return { touch: false, lines: l.lines, cut: l.cut, letters: size, more: { plate }, w: Math.max(size, ...l.lines.map(x => textWidth(x, size))) + (plate ? 2 * PLATE.x : 0), h: l.lines.length * LINE * size + (plate ? 2 * PLATE.y : 0) }; };
/** On a dial: a visitor stands, so the name is large, and smaller only when it is long. */
const NAME = 12, VALUE = 9;
export const VALUE_LETTERS = VALUE;
type Read = Pick<Sized, 'min' | 'max' | 'unit' | 'digits' | 'reads'>;
/** What one reads on a dial when its channel holds `v`. */
export function dialText(v: number, t: Read): string {
  if (!t.reads) return shownValue(v, t);
  const { from, to } = t.reads, u = Math.min(1, Math.max(0, (v - t.min!) / (t.max! - t.min!)));
  return shownValue(from + u * (to - from), { ...t, min: Math.min(from, to), max: Math.max(from, to) });
}
/** The room for its number. On a way of its own the middle may have more digits than both ends: 12.5 between 0 and 40. */
export const dialWidth = (t: Read, size: number): number => Math.max(...[t.min!, t.max!, ...(t.reads ? [0.123, 0.877].map(u => t.min! + u * (t.max! - t.min!)) : [])].map(v => textWidth(dialText(v, t), size)));
/** The name over a slider, beside its value. */
export const sliderName = (text: string, w: number, t: Read): Lines => { const room = w - dialWidth(t, VALUE) - 6 - 2 * PLATE.x; return fitName(text, NAME, 1, () => room); };
/** The name in the opening of a ring. At a side it runs towards the end of the table: there only so far, and then smaller. */
export const ringName = (text: string, r: number, at: number): Lines => { const all = r * 0.95, side = Math.min(all, 34 / Math.max(0.01, Math.abs(polar(1, at).x))), l = fitText(text, NAME, SMALLEST, 1, () => side); return l.cut ? fitName(text, SMALLEST, 1, () => all) : l; };
const picture: Measure = ({ set }) => { const size = Math.max(5, num(set('Size'), 50)), file = set('File'); return { touch: false, file: typeof file === 'string' ? file : null, w: size, h: size }; };
const dial: Measure = ({ project, set, text, input }) => {
  const name = set('Channel'), id = typeof name === 'string' && name !== '' ? name : undefined, c = id !== undefined && Object.hasOwn(project.channels, id) ? project.channels[id] : undefined, a = num(set('Min'), 0), b = num(set('Max'), 0), mine = a !== 0 || b !== 0;
  const min = mine ? Math.min(a, b) : c?.min ?? 0, max = mine ? Math.max(a, b) : c?.max ?? Math.max(1, min + 1), size = num(set('Size'), 0), own = input('Unit'), from = num(input('Lowest'), 0), to = num(input('Highest'), 0), /* The unit of the channel is that of its value: not of another number. */ unit = typeof own === 'string' && own !== '' ? own : from !== 0 || to !== 0 ? undefined : c?.unit, digits = Number(set('Decimals')), bare = input('Show Text') === false;
  const all = { touch: true, ...(id !== undefined && { channel: id }), min, max: max > min ? max : min + 1, ...(unit !== undefined && { unit }), ...((from !== 0 || to !== 0) && { reads: { from, to } }), ...(set('Decimals') !== undefined && digits >= 0 && { digits }), ...(bare && { bare }) };
  if (set('Look') === 'Slider') { const w = Math.max(30, size || SLIDER); return { ...all, look: 'Slider', cut: !bare && sliderName(text, w, all).cut, w, h: FINGER_MM + 9 }; }
  const w = size ? 2 * ringOf(size) : 0;
  // Where the table ends, the dial takes the part of the circle that a finger still reaches: its name first, then its way.
  const bend: Bend = (open, inner) => {
    for (let r = inner + RING_HALF; r <= inner + RING_HALF + 60; r += 5) {
      const f = open(r - RING_HALF, r + RING_HALF), words = RING_GAP * 65 / r, air = 6;
      if (f && f.span > words + 50) { const from = f.mid - f.span / 2; return { w: 2 * r, arc: f, more: { words: from + words / 2, from: from + words, to: from + f.span - air } satisfies Way }; }
    }
    return {};
  };
  return { ...all, look: 'Ring', gap: 180, band: RING_HALF, w, h: w, bend };
};
/** The way of a dial that is not a whole ring: from one angle to the other. `words`: where its name stands. */
export interface Way { words: number; from: number; to: number }
const LAYOUTS: Grouping['layout'][] = ['Ring', 'Arc', 'Row', 'Stack', 'Free'];
const group: Measure = ({ set }) => ({ touch: false, w: 30, h: 30, group: { layout: LAYOUTS.find(l => l === set('Layout')) ?? 'Ring', distance: Math.max(0, num(set('Distance'), 0)), angle: num(set('Angle'), 0), span: Math.max(0, num(set('Span'), 120)), gap: num(set('Gap'), 5) } });

export const MEASURES: Record<string, Measured> = {
  'artlux/button@1': { kind: 'button', measure: button }, 'artlux/dial@1': { kind: 'dial', measure: dial }, 'artlux/label@1': { kind: 'label', measure: label }, 'artlux/picture@1': { kind: 'picture', measure: picture }, 'artlux/group@1': { kind: 'group', measure: group },
  ...WIDGET_MEASURES,
};
