// The ready-made widgets of a puck UI (puck-designer.md §5): their pins, and the rules of a list of items, in one place for the graph, the check,
// the edits and the drawing. What each one does is said by its `about`; the code is in ix-graph, the drawing in ix-puck.
import type { Pins, PinSpec } from './nodes.ts';
import type { Colour, Value, ValueKind } from './values.ts';

const mm = { unit: 'mm' } as const, degrees = { unit: 'degrees' } as const, seldom = { optional: true } as const;
const n = (name: string, value: number, more: Partial<PinSpec> = {}): PinSpec => ({ name, kind: 'number', value, ...more });
const show: PinSpec = { name: 'Show', kind: 'switch', value: true, ...seldom }, enabled: PinSpec = { name: 'Enabled', kind: 'switch', value: true, ...seldom };
/** Nothing there: the colour of the PuckPage. So one colour changes a whole puck UI, and a widget may still have its own. */
const tint: PinSpec = { name: 'Colour', kind: 'colour', value: null, ...seldom };
const page: PinSpec = { name: 'On Page', kind: 'text', value: '' }, /** The Group it stands in. */ within: PinSpec = { name: 'In', kind: 'text', value: '', ...seldom }, channel: PinSpec = { name: 'Channel', kind: 'text', value: '' }, place: PinSpec = { name: 'Place', kind: 'point', value: { x: 0, y: 0 }, unit: 'mm' };
/** Where a ring begins. Its Size is how thick it is, so it needs this to stand around something that the author has placed. */
const away = n('Distance', 0, { min: 0, max: 300, ...mm, ...seldom });
const wide = n('Size', 0, { min: 0, max: 600, ...mm }), text: PinSpec = { name: 'Text', kind: 'text', value: '' };

/** The signs a round button can carry. Drawn by the app: no file is needed. */
export const ICONS = ['None', 'Play', 'Pause', 'Film', 'Picture', 'Music', 'Question', 'Info', 'Map', 'Clock', 'Star', 'Heart', 'Home', 'Back', 'Next', 'Check', 'Close', 'Book', 'Globe', 'Light', 'Speech', 'Person'] as const;
export const MAX_ITEMS = 8;
const FIRST = 'Start\nFilms\nQuiz', items: PinSpec = { name: 'Items', kind: 'text', value: FIRST, lines: true }, chosen: PinSpec = { name: 'Chosen', kind: 'text', value: '', ...seldom };
const pick = (name: string, tags: string[], about: string, set: PinSpec[] = [], out: PinSpec[] = []) => ({ name, category: 'Interface', place: 'puck' as const, tags: ['choose', 'choice', 'menu', 'items', ...tags], in: [show, enabled, tint], out: [chosen, ...out], set: [page, within, items, channel, wide, away, ...set],
  about: `${about} Items: one for each line, 2 to 8. Each has an event output with its name, that fires when it is tapped. With a Channel, the item is written there, and the one that stands there is lit, whoever wrote it. Distance is from the middle of the puck to its near edge; 0 is the first free ring. Without a name in On Page it is on every page.` });
const other = (name: string, tags: string[], about: string, pins: Pins) => ({ name, category: 'Interface', place: 'puck' as const, tags, about, ...pins, set: [page, within, ...pins.set!] });
const look: PinSpec = { name: 'Look', kind: 'choice', value: 'Ring', choices: ['Ring', 'Round'] };

export const WIDGETS = {
  'artlux/radial-menu@1': pick('RadialMenu', ['radial', 'circular', 'pie', 'slices', 'ring', 'segments'], 'A menu around the puck: one slice for each item. Span is how much of the circle it takes.', [n('Span', 360, { min: 60, max: 360, ...degrees })]),
  'artlux/button-ring@1': pick('ButtonRing', ['radial', 'circular', 'round buttons', 'icons', 'ring'], 'Round buttons on a ring around the puck, each with a sign or its name.'),
  'artlux/carousel@1': pick('Carousel', ['turn', 'cards', 'gallery', 'browse', 'slides', 'pictures', 'wheel'], 'Cards around the puck. Turning the puck brings the next one to the front and writes it to the Channel; a tap on the front card fires its event. A card can have a picture.', [], [n('Between', 0, { min: -1, max: 1, ...seldom })]),
  'artlux/arc-slider@1': other('ArcSlider', ['turn', 'slider', 'arc', 'radial', 'circular', 'volume'], 'A slider on a piece of a ring around the puck, for one finger. It writes its Channel, as a Dial does. Middle is where it stands: 0 is away from the reader, 90 at the right. Min and Max both 0: the limits of the channel. Size is the width of the ring; 0 is the usual one.', { in: [show, enabled, tint], out: [n('Value', 0)], set: [channel, wide, n('Min', 0), n('Max', 0), n('Middle', 90, { min: -360, max: 360, ...degrees }), n('Span', 120, { min: 60, max: 300, ...degrees })] }),
  'artlux/step-ring@1': other('StepRing', ['turn', 'notches', 'steps', 'radial', 'circular', 'level', 'detent'], 'A ring with notches, one for each value from Min to Max. Turning the puck goes from one to the next and catches there; a finger can also tap a notch. It writes its Channel. Min and Max both 0: the limits of the channel.', { in: [show, enabled, tint], out: [n('Value', 0), n('Between', 0, { min: -1, max: 1, ...seldom })], set: [channel, wide, n('Min', 0), n('Max', 0), n('Steps', 5, { min: 2, max: 12 })] }),
  'artlux/toggle@1': other('Toggle', ['switch', 'on off', 'yes no'], 'A switch with its name beside it. A tap turns its Channel on or off; On reads the channel.', { in: [show, enabled, tint], out: [{ name: 'On', kind: 'switch', value: false }], set: [channel, place, n('Size', 20, { min: 18, max: 80, ...mm })] }),
  'artlux/xy-pad@1': other('XYPad', ['pad', 'two values', 'joystick', 'position', 'drag'], 'A field for one finger that sets two values at once. Its Channel is a point; X and Y read it: 0, 0 is the bottom left corner, 1, 1 the top right one.', { in: [show, enabled, tint], out: [n('X', 0), n('Y', 0)], set: [channel, place, n('Size', 60, { min: 40, max: 200, ...mm })] }),
  'artlux/gauge@1': other('Gauge', ['meter', 'level', 'progress', 'show a value', 'arc', 'radial', 'circular'], 'Shows a value as an arc and a number. Look: a ring around the puck, or a round one with a Place of its own.', { in: [n('Value', 0), show, tint], out: [], set: [look, place, wide, n('Min', 0), n('Max', 1)] }),
  'artlux/countdown@1': other('Countdown', ['timer', 'time left', 'clock', 'ring', 'radial', 'circular'], 'A ring that empties. It counts nothing itself: Done goes from 0 to 1, for instance from the Value of an Animator. Seconds is the whole time, for the number it shows; 0 shows none.', { in: [n('Done', 0, { min: 0, max: 1 }), show, tint], out: [], set: [look, place, wide, n('Seconds', 30, { min: 0, unit: 's' })] }),
  'artlux/badges@1': other('Badges', ['progress', 'done', 'collected', 'points', 'steps', 'score'], 'Shows how many of a few things are done: 3 of 4.', { in: [n('Done', 0, { min: 0 }), show, tint], out: [], set: [n('Of', 4, { min: 1, max: 8 }), place, n('Size', 14, { min: 8, max: 60, ...mm })] }),
  'artlux/card@1': other('Card', ['text', 'story', 'picture', 'title', 'information', 'read'], 'A card to read: a picture at the left if there is one, the name of the node as the title, and Text below. It grows with its text. Size is the width of the text.', { in: [text, show, tint], out: [], set: [{ name: 'File', kind: 'content', value: null, optional: true }, place, n('Size', 104, { min: 50, max: 300, ...mm }), { name: 'Align', kind: 'choice', value: 'Left', choices: ['Left', 'Centre'] }] }),
  'artlux/arc-label@1': other('ArcLabel', ['text', 'title', 'round text', 'curved', 'along the ring', 'circular'], 'A text that runs along a ring around the puck: what arrives on Text, or else the name of the node. Size is the height of its letters. Distance is from the middle of the puck to them; 0 is the first free ring.', { in: [text, show, tint], out: [], set: [n('Size', 10, { min: 5, max: 40, ...mm }), away, { name: 'Side', kind: 'choice', value: 'Top', choices: ['Top', 'Bottom'] }] }),
};
/** One can become another of its family and keeps its items, its channel and its wires. */
export const SWAPS: string[][] = [['artlux/radial-menu@1', 'artlux/button-ring@1', 'artlux/carousel@1'], ['artlux/dial@1', 'artlux/arc-slider@1', 'artlux/step-ring@1'], ['artlux/gauge@1', 'artlux/countdown@1']];
export const hasItems = (use: string): boolean => SWAPS[0]!.includes(use);
/** What the Channel of a widget must hold, for those that are of no use without one. */
export const WRITES: Record<string, ValueKind> = { 'artlux/dial@1': 'number', 'artlux/arc-slider@1': 'number', 'artlux/step-ring@1': 'number', 'artlux/toggle@1': 'switch', 'artlux/xy-pad@1': 'point' };
/** What an item can be written into: its name, or for a number its place, 1 for the first. */
export const ITEM_CHANNELS: ValueKind[] = ['text', 'choice', 'number'];

const RESERVED = ['Chosen', 'Between'];
/** One item for each line. Only good ones are in the list, so there is never an output that cannot be wired; `wrong` says why one is not. */
export function itemsOf(v: Value | undefined): { items: string[]; wrong: string | null } {
  const all = (typeof v === 'string' ? v : FIRST).split(/\r?\n/).map(s => s.trim()).filter(Boolean), items: string[] = [];
  let wrong: string | null = null;
  for (const s of all) {
    const bad = items.includes(s) ? `"${s}" is there twice` : RESERVED.includes(s) ? `"${s}" is the name of another output` : s.includes('/') ? `"${s}": an item cannot have a / in its name` : items.length === MAX_ITEMS ? `there is room for ${MAX_ITEMS} items` : null;
    if (bad) wrong ??= bad; else items.push(s);
  }
  return { items, wrong: wrong ?? (items.length < 2 ? 'a choice needs two items' : null) };
}
export const itemValue = (items: readonly string[], item: string, kind: ValueKind): Value => (kind === 'number' ? items.indexOf(item) + 1 : item);
export const itemAt = (items: readonly string[], v: Value | undefined): string => (typeof v === 'number' ? items[Math.round(v) - 1] ?? '' : typeof v === 'string' && items.includes(v) ? v : '');
/**
 * Which old item became which new one, when the author wrote the lines again. What has the same name is the same item, wherever it stands now.
 * Between two of those, the lines that are left are paired in their order, if there are as many as before: then somebody wrote another
 * name on the line. Otherwise nobody can say, and a new item begins without wires.
 */
export function renamedItems(before: readonly string[], after: readonly string[]): Map<string, string> {
  const to = new Map(before.filter(s => after.includes(s)).map(s => [s, s]));
  const gaps = (l: readonly string[], known: (s: string) => boolean) => { const out: string[][] = [[]]; for (const s of l) if (known(s)) out.push([]); else out.at(-1)!.push(s); return out; };
  const a = gaps(before, s => after.includes(s)), b = gaps(after, s => before.includes(s));
  // Turned round as well as renamed: then only a rename alone is sure.
  const same = before.filter(s => after.includes(s)).join('\n') === after.filter(s => before.includes(s)).join('\n');
  if (same) a.forEach((g, i) => { if (g.length === b[i]!.length) g.forEach((s, k) => to.set(s, b[i]![k]!)); });
  else { const x = a.flat(), y = b.flat(); if (x.length === 1 && y.length === 1) to.set(x[0]!, y[0]!); }
  return to;
}
/** `Icon 3` and `Picture 3` belong to the third item. */
export const PER_ITEM: Record<string, string> = { 'artlux/button-ring@1': 'Icon', 'artlux/carousel@1': 'Picture' };
export function itemPins(use: keyof typeof WIDGETS, set: Record<string, Value>): Pins {
  const base = WIDGETS[use] as Pins, { items } = itemsOf(set.Items), own = PER_ITEM[use];
  return { ...base, out: [...items.map((name): PinSpec => ({ name, kind: 'event' })), ...base.out],
    set: [...base.set!, ...(own ? items.map((_, i): PinSpec => (own === 'Icon' ? { name: `Icon ${i + 1}`, kind: 'choice', value: 'None', choices: [...ICONS] } : { name: `Picture ${i + 1}`, kind: 'content', value: null, optional: true })) : [])] };
}
export const isColour = (v: Value | undefined): v is Colour => typeof v === 'object' && v !== null && 'r' in v;
export const STYLES = ['Line', 'Solid', 'Glass', 'Soft'] as const;
export type Style = (typeof STYLES)[number];
