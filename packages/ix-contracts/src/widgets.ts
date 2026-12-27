// The ready-made widgets of a puck UI (puck-designer.md §5): their pins, and the rules of a list of items, in one place for the graph, the check,
// the edits and the drawing. What each one does is said by its `about`; the code is in ix-graph, the drawing in ix-puck.
import type { Pins, PinSpec } from './nodes.ts';
import type { Colour, Value, ValueKind } from './values.ts';
import { SAYS_CARD, SAYS_ICON, SAYS_ICON_FILE, SAYS_ICON_PATH, SAYS_ITEM } from './says.ts';

const mm = { unit: 'mm' } as const, degrees = { unit: 'degrees' } as const, seldom = { optional: true } as const;
const n = (name: string, value: number, more: Partial<PinSpec> = {}): PinSpec => ({ name, kind: 'number', value, ...more });
const show: PinSpec = { name: 'Show', kind: 'switch', value: true, ...seldom }, enabled: PinSpec = { name: 'Enabled', kind: 'switch', value: true, ...seldom };
/** Nothing there: the colour of the PuckPage. So one colour changes a whole puck UI, and a widget may still have its own. */
const tint: PinSpec = { name: 'Colour', kind: 'colour', value: null, ...seldom };
const page: PinSpec = { name: 'On Page', kind: 'text', value: '' }, /** The Group it stands in. */ within: PinSpec = { name: 'In', kind: 'text', value: '', ...seldom }, channel: PinSpec = { name: 'Channel', kind: 'text', value: '' }, place: PinSpec = { name: 'Place', kind: 'point', value: { x: 0, y: 0 }, unit: 'mm' };
/** Where a ring begins. Its Size is how thick it is, so it needs this to stand around something that the author has placed. */
const away = n('Distance', 0, { min: 0, max: 300, ...mm, ...seldom });
const wide = n('Size', 0, { min: 0, max: 600, ...mm }), text: PinSpec = { name: 'Text', kind: 'text', value: '' }, /** The words on it, from a wire: for two languages, or a name that changes. */ says: PinSpec = { ...text, ...seldom };

/** The signs a round button can carry. Drawn by the app: no file is needed. */
export const ICONS = ['None', 'Play', 'Pause', 'Film', 'Picture', 'Music', 'Question', 'Info', 'Map', 'Clock', 'Star', 'Heart', 'Home', 'Back', 'Next', 'Check', 'Close', 'Book', 'Globe', 'Light', 'Speech', 'Person'] as const;
export const MAX_ITEMS = 8;
/** Of a Carousel that gets its things by a list: only those near the front are drawn, but a hand turns to each. */
export const MAX_THINGS = 60;
const FIRST = 'Start\nFilms\nQuiz', items: PinSpec = { name: 'Items', kind: 'text', value: FIRST, lines: true }, chosen: PinSpec = { name: 'Chosen', kind: 'text', value: '', ...seldom };
/** Other words for the same items, one on each line or a list: the outputs keep the names in Items, so a wire stays when the language changes. */
const words: PinSpec = { name: 'Words', kind: 'text', value: '', many: true, lines: true, ...seldom };
const pick = (name: string, tags: string[], about: string, set: PinSpec[] = [], out: PinSpec[] = [], more: PinSpec[] = []) => ({ name, category: 'Interface', place: 'puck' as const, tags: ['choose', 'choice', 'menu', 'items', 'topics', ...tags], in: [show, enabled, tint, words, ...more], out: [chosen, ...out], about, set: [page, within, items, channel, wide, away, ...set] });
/** What a tap does with the choice. *Press* is what it always was: an event, and the channel if there is one. */
export const TAPS = ['Press', 'Choose', 'Choose or let go'] as const;
const tap: PinSpec = { name: 'Tap', kind: 'choice', value: 'Press', choices: [...TAPS] };
const surfaces: PinSpec[] = [{ name: 'Chosen Colour', kind: 'colour', value: null, ...seldom }, { name: 'Button Colour', kind: 'colour', value: null, ...seldom }], /** Of round ones: how thick the line around them is. 0: as the style has it. */ rim = n('Rim', 0, { min: 0, max: 6, ...mm, ...seldom });
/** Of those that hold a choice by themselves (ix-graph): a RadialMenu and a ButtonRing. */
const choosing: PinSpec[] = [...surfaces, { name: 'Choose', kind: 'text', value: '', also: ['number'], ...seldom }, { name: 'Let Go', kind: 'event', ...seldom }, { name: 'Possible', kind: 'text', value: '', also: ['list'], lines: true, ...seldom }];
const held: PinSpec[] = [n('Chosen Number', 0, seldom), { name: 'Changed', kind: 'event', ...seldom }];
/** What one chooses, by a list from a wire. Its names are known only while it runs, so they have no outputs of their own. */
const things: PinSpec = { name: 'Things', kind: 'text', value: '', also: ['list'], lines: true, ...seldom }, tapped: PinSpec = { name: 'Tapped', kind: 'event', ...seldom };
const other = (name: string, tags: string[], about: string, pins: Pins) => ({ name, category: 'Interface', place: 'puck' as const, tags, about, ...pins, set: [page, within, ...pins.set!] });
const look: PinSpec = { name: 'Look', kind: 'choice', value: 'Ring', choices: ['Ring', 'Round'] };

/** Of a ButtonRing: a button that leads nowhere now is seen and dead, or it is not there. */
export const NOT_POSSIBLE = ['Faint', 'Left out'] as const;
/** Where the word of a button with an icon stands. One without an icon always has its word. */
export const WORDS_AT = ['Under', 'Inside', 'Nowhere'] as const;
/** Seen by the reader. The side is a wish: where there is no room, it goes to another one. */
/** Of a Carousel. Round ones show their picture alone, and nothing but the picture: the name belongs beside the thing, or on an ArcLabel. */
export const CARD_LOOKS = ['Cards', 'Round'] as const;
export const CARD_SIDES = ['Automatic', 'Right', 'Left', 'Above', 'Below'] as const;
/** When a TimeRing runs by itself. Turning the puck always takes over. */
export const PLAYS = ['By a tap', 'When it is put down', 'Never'] as const;
export const WIDGETS = {
  'artlux/radial-menu@1': pick('RadialMenu', ['radial', 'circular', 'pie', 'slices', 'ring', 'segments'], 'A menu around the puck, cut into slices. A tap on a slice chooses it.', [n('Span', 360, { min: 60, max: 360, ...degrees }), tap], held, choosing),
  'artlux/button-ring@1': pick('ButtonRing', ['radial', 'circular', 'round buttons', 'icons', 'ring', 'svg', 'radio', 'select', 'tabs'], 'Round buttons on a ring around the puck, each with an icon and a word. A tap chooses one.',
    [tap, n('Button Size', 0, { min: 0, max: 80, ...mm, ...seldom }), n('Angle', 0, { min: -360, max: 360, ...degrees, ...seldom }), n('Span', 360, { min: 30, max: 360, ...degrees, ...seldom }), { name: 'Turn With Puck', kind: 'switch', value: false, ...seldom }, { name: 'Words At', kind: 'choice', value: 'Under', choices: [...WORDS_AT], ...seldom }, rim, { name: 'Not Possible', kind: 'choice', value: 'Faint', choices: [...NOT_POSSIBLE], ...seldom }], [...held, tapped, { name: 'Later Chosen', kind: 'event', ...seldom }], [...choosing, { name: 'Later', kind: 'text', value: '', also: ['list'], lines: true, ...seldom }, { name: 'Later Sign', kind: 'text', value: 'Clock', ...seldom }, things, { name: 'Icons', kind: 'text', value: '', also: ['list'], lines: true, ...seldom }]),
  'artlux/carousel@1': pick('Carousel', ['turn', 'cards', 'gallery', 'browse', 'slides', 'pictures', 'wheel'], 'Cards around the puck. Turning the puck brings the next card to the front and chooses it. A tap on the front card fires its event.',
    [{ name: 'Look', kind: 'choice', value: 'Cards', choices: [...CARD_LOOKS], ...seldom }, n('Card Size', 0, { min: 0, max: 200, ...mm, ...seldom }), n('Angle', 0, { min: -360, max: 360, ...degrees, ...seldom }), n('Span', 0, { min: 0, max: 360, ...degrees, ...seldom }), rim], [n('Between', 0, { min: -1, max: 1, ...seldom }), ...held, tapped],
    [things, { name: 'Pictures', kind: 'text', value: '', also: ['list'], lines: true, ...seldom }, { name: 'Turn Sign', kind: 'switch', value: false, ...seldom }, ...surfaces, { name: 'Choose', kind: 'text', value: '', also: ['number'], ...seldom }]),
  'artlux/arc-slider@1': other('ArcSlider', ['turn', 'slider', 'arc', 'radial', 'circular', 'volume'], 'A slider on a part of a ring around the puck, for one finger. It changes the number in its channel.', { in: [show, enabled, says, tint], out: [n('Value', 0)], set: [channel, wide, n('Min', 0), n('Max', 0), n('Middle', 90, { min: -360, max: 360, ...degrees }), n('Span', 120, { min: 60, max: 300, ...degrees })] }),
  'artlux/step-ring@1': other('StepRing', ['turn', 'notches', 'steps', 'radial', 'circular', 'level', 'detent'], 'A ring with notches, one for each value. Turn the puck, or tap a notch. It changes the number in its channel.', { in: [show, enabled, says, tint], out: [n('Value', 0), n('Between', 0, { min: -1, max: 1, ...seldom })], set: [channel, wide, n('Min', 0), n('Max', 0), n('Steps', 5, { min: 2, max: 12 })] }),
  'artlux/time-ring@1': other('TimeRing', ['turn', 'timeline', 'time line', 'years', 'months', 'history', 'scrub', 'grow', 'marks', 'play', 'radial'], 'A time line around the puck. Turning the puck goes along it, and it holds at each mark. A tap on Play lets it run by itself. It changes the number in its channel.', { in: [show, enabled, says, tint, { name: 'Marks', kind: 'text', value: '', many: true, lines: true }, { name: 'Reads', kind: 'text', value: '', ...seldom }],
    out: [n('Value', 0), { name: 'Mark', kind: 'text', value: '' }, n('Mark Number', 0, seldom), { name: 'Reached', kind: 'event', ...seldom }, { name: 'Playing', kind: 'switch', value: false, ...seldom }, n('Between', 0, { min: -1, max: 1, ...seldom })],
    set: [channel, wide, n('Min', 0), n('Max', 0), n('Turns', 1, { min: 0.25, max: 10 }), n('Magnet', 12, { min: 0, max: 45, ...degrees, ...seldom }), { name: 'Plays', kind: 'choice', value: 'By a tap', choices: [...PLAYS] }, n('Seconds', 20, { min: 1, max: 600, unit: 's' })] }),
  'artlux/toggle@1': other('Toggle', ['switch', 'on off', 'yes no'], 'A switch with its name beside it. A tap turns its channel on or off.', { in: [show, enabled, says, tint], out: [{ name: 'On', kind: 'switch', value: false }], set: [channel, place, n('Size', 20, { min: 18, max: 80, ...mm })] }),
  'artlux/xy-pad@1': other('XYPad', ['pad', 'two values', 'joystick', 'position', 'drag'], 'A field for one finger that changes two values at once: X and Y.', { in: [show, enabled, says, tint], out: [n('X', 0), n('Y', 0)], set: [channel, place, n('Size', 60, { min: 40, max: 200, ...mm })] }),
  'artlux/gauge@1': other('Gauge', ['meter', 'level', 'progress', 'show a value', 'arc', 'radial', 'circular'], 'Shows a value as an arc and a number.', { in: [n('Value', 0), show, says, tint], out: [], set: [look, place, wide, n('Min', 0), n('Max', 1)] }),
  'artlux/countdown@1': other('Countdown', ['timer', 'time left', 'clock', 'ring', 'radial', 'circular'], 'A ring that empties, to show how much time is left. It does not count: an Animator does that.', { in: [n('Done', 0, { min: 0, max: 1 }), show, says, tint], out: [], set: [look, place, wide, n('Seconds', 30, { min: 0, unit: 's' })] }),
  'artlux/badges@1': other('Badges', ['progress', 'done', 'collected', 'points', 'steps', 'score'], 'Shows how many of a few things are done, like 3 of 4.', { in: [n('Done', 0, { min: 0 }), show, says, tint], out: [], set: [n('Of', 4, { min: 1, max: 8 }), place, n('Size', 14, { min: 8, max: 60, ...mm })] }),
  'artlux/card@1': other('Card', ['text', 'story', 'picture', 'title', 'information', 'read'], 'A card to read: a title, a text and perhaps an image. It grows with its text.', { in: [{ ...says, name: 'Title' }, text, show, tint], out: [], set: [{ name: 'File', kind: 'content', value: null, optional: true }, place, n('Size', 104, { min: 50, max: 300, ...mm }), { name: 'Align', kind: 'choice', value: 'Left', choices: ['Left', 'Centre'] }, n('Title Letters', 0, { min: 0, max: 40, ...mm, ...seldom }), n('Text Letters', 0, { min: 0, max: 40, ...mm, ...seldom }), { name: 'Look', kind: 'choice', value: 'As the page', choices: ['As the page', 'Light', 'Dark'], ...seldom }, { name: 'Side', kind: 'choice', value: 'Automatic', choices: [...CARD_SIDES], ...seldom }, away] }),
  'artlux/arc-label@1': other('ArcLabel', ['text', 'title', 'round text', 'curved', 'along the ring', 'circular'], 'Words that run along a ring around the puck. They show the text that arrives, or else the name of the node.', { in: [text, show, tint], out: [], set: [n('Size', 10, { min: 5, max: 40, ...mm }), away, { name: 'Side', kind: 'choice', value: 'Top', choices: ['Top', 'Bottom'] }] }),
};
/** One can become another of its family and keeps its items, its channel and its wires. */
export const SWAPS: string[][] = [['artlux/radial-menu@1', 'artlux/button-ring@1', 'artlux/carousel@1'], ['artlux/dial@1', 'artlux/arc-slider@1', 'artlux/step-ring@1'], ['artlux/gauge@1', 'artlux/countdown@1']];
export const hasItems = (use: string): boolean => SWAPS[0]!.includes(use);
/** What the Channel of a widget must hold, for those that are of no use without one. */
export const WRITES: Record<string, ValueKind> = { 'artlux/dial@1': 'number', 'artlux/arc-slider@1': 'number', 'artlux/step-ring@1': 'number', 'artlux/time-ring@1': 'number', 'artlux/toggle@1': 'switch', 'artlux/xy-pad@1': 'point' };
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
/** `Icon 3` and `Picture 3` belong to the third item. An icon is a sign of ours, a drawing of the project, or the path of one; a file comes before a path, a path before a sign. */
export const PER_ITEM: Record<string, string[]> = { 'artlux/button-ring@1': ['Icon', 'Icon File', 'Icon Path'], 'artlux/carousel@1': ['Picture'] };
const ofItem = (own: string, i: number): PinSpec => { const name = `${own} ${i + 1}`; return own === 'Icon' ? { name, kind: 'choice', value: 'None', choices: [...ICONS], about: SAYS_ICON } : own === 'Icon Path' ? { name, kind: 'text', value: '', about: SAYS_ICON_PATH, ...seldom } : { name, kind: 'content', value: null, about: own === 'Icon File' ? SAYS_ICON_FILE : SAYS_CARD, ...seldom }; };
export function itemPins(use: keyof typeof WIDGETS, set: Record<string, Value>): Pins {
  const base = WIDGETS[use] as Pins, { items } = itemsOf(set.Items), own = PER_ITEM[use] ?? [];
  // An item may have the name of an output that came later: then the item keeps it, and its wires.
  return { ...base, out: [...items.map((name): PinSpec => ({ name, kind: 'event', about: SAYS_ITEM })), ...base.out.filter(o => !items.includes(o.name))],
    set: [...base.set!, ...items.flatMap((_, i) => own.map(o => ofItem(o, i)))] };
}
/** The words that a visitor reads, one for each item: from the input Words, and where a line is empty the item itself. */
export function itemWords(items: readonly string[], v: Value | undefined): string[] {
  const l = (Array.isArray(v) ? v : [v]).flatMap(s => (typeof s === 'string' ? s.split(/\r?\n/) : typeof s === 'number' ? [String(s)] : [])).map(s => s.trim());
  return l.some(Boolean) ? items.map((s, i) => l[i] || s) : [...items];
}
/** Which item a text or a number of the logic means: its name, or its place, 1 for the first. '' = none. */
export const itemFor = (items: readonly string[], v: Value | undefined): string => { const s = typeof v === 'string' ? v.trim() : v, i = itemAt(items, s); return i || typeof s !== 'string' || !s ? i : items.find(x => x.toLowerCase() === s.toLowerCase()) ?? (/^\d+$/.test(s) ? items[Number(s) - 1] ?? '' : ''); };
const linesOf = (v: Value | undefined): string[] => (Array.isArray(v) ? v : [v]).flatMap(s => (typeof s === 'string' ? s.split(/\r?\n/) : typeof s === 'number' ? [String(s)] : [])).map(s => s.trim()).filter(Boolean);
/** An empty text on such an input asks for nothing. An empty list is an answer: none. */
const said = (v: Value | undefined): boolean => Array.isArray(v) || typeof v === 'string' && v.trim() !== '';
/** Which items are possible now, by *Possible*. Null: nobody said, so all are. For the logic, the drawing, the finger and the simulated finger alike. */
export const possibleOf = (items: readonly string[], v: Value | undefined): Set<string> | null => (said(v) ? new Set(linesOf(v).map(s => itemFor(items, s)).filter(Boolean)) : null);
/** What a hand may take: what is possible now, and what is possible at another time. Null: all. */
export const mayOf = (items: readonly string[], now: Readonly<Record<string, Value>> | undefined): Set<string> | null => { const may = possibleOf(items, now?.Possible); if (may) for (const s of laterOf(items, now)) may.add(s); return may; };
/** Those of *Later* that are not possible already. */
export const laterOf = (items: readonly string[], now: Readonly<Record<string, Value>> | undefined): string[] => { const later = now?.Later === undefined ? null : possibleOf(items, now.Later), may = later && possibleOf(items, now?.Possible); return later ? items.filter(s => later.has(s) && !may?.has(s)) : []; };
/** The things that come by a list, each name once. A line `name = picture` is the thing of that name: so one text can go to *Things* and to *Icons*. Null: none came, so its Items count. */
export const thingsIn = (use: string, v: Value | undefined): string[] | null => { const most = use === 'artlux/carousel@1' ? MAX_THINGS : use === 'artlux/button-ring@1' ? MAX_ITEMS : 0; return most && said(v) ? [...new Set(linesOf(v).map(s => s.split('=')[0]!.trim()).filter(Boolean))].slice(0, most) : null; };
/** May a finger tap it now? The real finger (ix-puck) and the simulated one (ix-play) both ask here, so they never differ. `now`: the values of the node in the last image. */
export const mayTap = (items: readonly string[], item: string, now: Readonly<Record<string, Value>> | undefined): boolean => items.includes(item) && (mayOf(items, now)?.has(item) ?? true);
/** Pictures or words for things that come and go: `name = picture` belongs to that name wherever it stands, and a line without = to the thing at its place. */
export function forThings(things: readonly string[], v: Value | undefined): (string | null)[] {
  const all = (Array.isArray(v) ? v : [v]).flatMap(s => (typeof s === 'string' ? s.split(/\r?\n/) : [])).map(s => s.trim()), by = new Map<string, string>(), low = (s: string) => s.trim().toLowerCase();
  for (const s of all) { const i = s.indexOf('='); if (i > 0) by.set(low(s.slice(0, i)), s.slice(i + 1).trim()); }
  return things.map((s, i) => by.get(low(s)) || (by.size ? null : all[i] || null));
}
export interface Mark { at: number; word: string }
export const MAX_MARKS = 24;
/** The marks of a time line: a line `12 One year` for each, or a list of numbers. Lines without any number stand at even steps from end to end. In their order, inside the limits, each place once. */
export function marksOf(v: Value | undefined, min: number, max: number): Mark[] {
  const l = (Array.isArray(v) ? v : [v]).flatMap((s): (string | number)[] => (typeof s === 'string' ? s.split(/\r?\n/).map(x => x.trim()).filter(Boolean) : typeof s === 'number' && Number.isFinite(s) ? [s] : []));
  const read = l.map((s): Mark | null => { if (typeof s === 'number') return { at: s, word: '' }; const m = /^(-?\d+(?:[.,]\d+)?)(?:\s*[:=]\s*|\s+|$)(.*)$/.exec(s); return m ? { at: Number(m[1]!.replace(',', '.')), word: m[2]! } : null; });
  const all = read.some(Boolean) ? read.filter(m => m !== null) : l.map((s, i) => ({ at: min + (l.length < 2 ? 0 : i / (l.length - 1)) * (max - min), word: String(s) }));
  return all.filter(m => m.at >= min && m.at <= max).sort((a, b) => a.at - b.at).filter((m, i, o) => !i || m.at !== o[i - 1]!.at).slice(0, MAX_MARKS);
}
export const isColour = (v: Value | undefined): v is Colour => typeof v === 'object' && v !== null && 'r' in v;
export const STYLES = ['Line', 'Solid', 'Glass', 'Soft'] as const;
export type Style = (typeof STYLES)[number];
