// The small nodes that join the others: decide, keep and count, chance, words, zones. Pins, texts and search words in one place; the code is in ix-graph (small.ts, chance.ts, zone.ts).
// The sentence of a pin stands beside it here, not in says.ts: many of these pins change with a setting.
import type { Channel } from './document.ts';
import { FORMULA } from './formula.ts';
import type { LibraryPins } from './library.ts';
import type { Pins, PinSpec } from './nodes.ts';
import { FOLDER_NODE } from './picture-folder.ts';
import { TABLE_NODE, TABLE_PINS } from './table-file.ts';
import type { PinKind, Value, ValueKind } from './values.ts';

type More = Partial<PinSpec>;
const EMPTY: Partial<Record<PinKind, Value>> = { number: 0, switch: false, text: '', colour: { r: 0, g: 0, b: 0 }, point: { x: 0, y: 0 }, list: [] };
const pin = (name: string, kind: PinKind, about: string, more: More = {}): PinSpec => (kind === 'event' ? { name, kind, about, ...more } : { name, kind, value: EMPTY[kind] ?? null, about, ...more });
const n = (name: string, value: number, about: string, more: More = {}) => pin(name, 'number', about, { value, ...more }), hears = (name: string, about: string, more: More = {}) => pin(name, 'event', about, more), choice = (name: string, choices: string[], about: string, more: More = {}) => pin(name, 'choice', about, { value: choices[0]!, choices, ...more });
const many: More = { also: ['list'] }, seldom = { optional: true } as const, pos = { min: 0 };

/** The words of the setting Kind, and what each one is on a wire. */
const KINDS = { Number: 'number', Text: 'text', Switch: 'switch', Colour: 'colour', Point: 'point', List: 'list', Picture: 'picture', Film: 'content', Transform: 'transform', Layer: 'layer', Entity: 'entity', Camera: 'camera' } as const satisfies Record<string, ValueKind>;
export const kindOf = (set: Record<string, Value>, first: ValueKind): ValueKind => (Object.hasOwn(KINDS, String(set.Kind)) ? KINDS[set.Kind as keyof typeof KINDS] : first);
/** The same pin for another kind of value. */
const as = (p: PinSpec, kind: ValueKind): PinSpec => { const { also: _, min: _a, max: _b, unit: _c, ...rest } = p; return { ...rest, kind, value: EMPTY[kind] ?? null }; };
export const swap = (l: PinSpec[], names: string[], kind: ValueKind, more: More = {}): PinSpec[] => l.map(p => (names.includes(p.name) ? { ...as(p, kind), ...more } : p));

export const CHANNEL_NODE = 'artlux/channel@1', IO_BOX = 'artlux/io-box@1', SWITCH = 'artlux/choose@1';
const GIVES = ['Number', 'Text', 'Switch', 'Colour', 'Point'], WHAT = 'What kind of value it is.';
const input = (i: number): PinSpec => pin(`Input ${i}`, 'picture', i === 1 ? 'It is given on when Which is 0.' : `It is given on when Which is ${i - 1}.`, i > 4 ? seldom : {});

const row = (name: string, category: string, tags: string, about: string, ins: PinSpec[], out: PinSpec[], set?: PinSpec[]): LibraryPins => ({ name, category, tags: tags.split(', '), about, in: ins, out, ...(set && { set }) });
const io = (kind: string, name: string, k: ValueKind, about: string, more: More = {}) => [kind, pin(name, k, about, more)] as const;
/** What the hand writes, by kind. */
const WRITTEN = Object.fromEntries([
  io('Number', 'Value', 'number', 'The number. Pull it with the mouse, or write it.'), io('Text', 'Text', 'text', 'The words.', { lines: true }), io('Switch', 'On', 'switch', 'On or off.'),
  io('Colour', 'Colour', 'colour', 'The colour.', { value: { r: 1, g: 1, b: 1 } }), io('Point', 'Point', 'point', 'The place.'), io('List', 'List', 'text', 'Numbers with a comma between them, such as 1, 2, 3. Words go too.', { value: '1, 2, 3' }),
]) as Record<string, PinSpec>;
/** The setting that holds the value of an IOBox. */
export const writtenIn = (set: Record<string, Value>): PinSpec => { const p = WRITTEN[String(set.Kind)] ?? WRITTEN.Number!, lo = set.Min, hi = set.Max; return p.kind === 'number' && typeof lo === 'number' && typeof hi === 'number' && hi > lo ? { ...p, min: lo, max: hi } : p; };

const TABLE = '# who | action / as the other one calls it | whom | class | when\nFarmer | sells to / buys from | Miller | sure | day\nMiller | sells to / buys from | Baker\nBaker | sells to / buys from | Farmer';
export const SMALL: Record<string, LibraryPins> = {
  ...TABLE_NODE,
  ...FOLDER_NODE,
  // Logic: decide
  [SWITCH]: row('Switch', 'Logic', 'select, choose, multiplexer, one of several, pick picture, alternative, choice, input selector, change camera, other view', 'Chooses one of several inputs and gives it on: which film, which picture, which colour, which camera. Which says the number of it, and 0 is the first. Kind says what they are.',
    [n('Which', 0, 'The number of the input: 0 is the first. After the last one it begins again.'), ...[1, 2, 3, 4, 5, 6, 7, 8].map(input)], [pin('Output', 'picture', 'What arrives on the chosen input.')],
    [choice('Kind', ['Picture', 'Film', 'Number', 'Text', 'Switch', 'Colour', 'Point', 'List', 'Transform', 'Layer', 'Entity', 'Camera'], 'What it chooses from. Film is the file, for a Timeline. Camera: from where a Renderer looks.')]),
  'artlux/equal@1': row('=', 'Math', '=, equals, equal, same, is, ==, same as, identical, isequal, compare text', 'Are two values the same? It compares two numbers or two texts. For "not the same", put a NOT behind it. For greater or less, take Threshold.',
    [n('A', 0, 'The first value.', { also: ['text', 'list'] }), n('B', 0, 'The second value. In a text, large and small letters count.', { also: ['text', 'list'] }), n('Margin', 0, 'How far apart two numbers may be and still count as the same.', { ...pos, ...seldom })],
    [pin('Result', 'switch', 'On while they are the same.', many)], [choice('Kind', ['Number', 'Text'], 'What you write into A and B. A wire may bring both.')]),
  'artlux/and@1': row('AND', 'Logic', 'both, all of them, every, together, gate, &&, logic, boolean, zone, zones, all zones, any zone, zone logic, combination', 'On when everything that arrives is on. Wire as many as you like into Input: both pucks are there, and it is evening.',
    [pin('Input', 'switch', 'Several wires, or a list. A number counts as on from 0.5.', { many: true })], [pin('Output', 'switch', 'On when all are on. With nothing wired it is off.')]),
  'artlux/or@1': row('OR', 'Logic', 'any, one of them, at least one, either, ||, logic, boolean, zone, zones, all zones, any zone, zone logic, combination', 'On when at least one thing that arrives is on. Wire as many as you like into Input.',
    [pin('Input', 'switch', 'Several wires, or a list. A number counts as on from 0.5.', { many: true })], [pin('Output', 'switch', 'On when one or more are on. With nothing wired it is off.')]),
  'artlux/not@1': row('NOT', 'Logic', 'invert switch, opposite, other way round, negate switch, flip, !, logic, boolean, unless', 'Turns on into off, and off into on.',
    [pin('Input', 'switch', 'On or off. A number counts as on from 0.5.', many)], [pin('Output', 'switch', 'The opposite.', many)]),
  'artlux/changed@1': row('Changed', 'Logic', 'change, detect change, onchange, difference, when it changes, new value, togedge, edge', 'Fires when a value is another one than before: another text, another colour, another item of a menu. The first value is no change.',
    [pin('Input', 'list', 'The value to watch, of any kind. A whole list counts as one value.', { also: ['number', 'text', 'switch', 'colour', 'point'] }), n('Margin', 0, 'How much a number must change before it counts. It looks back to the last time that it fired.', { ...pos, ...seldom })],
    [hears('Changed', 'Fires when the value has changed.')]),
  // Logic: keep and count
  'artlux/sample-hold@1': row('S+H', 'Logic', 'sample and hold, sample, hold, keep, keep value, freeze, remember value, store, latch', 'Keeps the value of one moment. When Sample fires, it takes what arrives on Input, and holds it until the next time.',
    [n('Input', 0, 'The value to keep.'), hears('Sample', 'Takes the value of now.')], [n('Output', 0, 'The value that was kept. Before the first event it is the value of the beginning.')], [choice('Kind', ['Number', 'Text', 'Switch', 'Colour', 'Point', 'List'], WHAT)]),
  'artlux/counter@1': row('Counter', 'Logic', 'count, count up, count down, plus one, score, points, number of, how often, next, togglelogic, flipflop, trigger, incrementor', 'Counts events: each tap adds one. With Max 1 and Mode Wrap it goes on and off in turn. It forgets when its block ends. A score that must stay belongs in a channel.',
    [hears('Up', 'Counts one step up.'), hears('Down', 'Counts one step down.'), hears('Reset', 'Goes back to Min.'), n('Min', 0, 'The lowest number, and the one where it begins.'), n('Max', 10, 'The highest number.'), n('Step', 1, 'How much is added each time.', { ...pos, ...seldom })],
    [n('Value', 0, 'The number now.'), pin('At Max', 'switch', 'On while the number is the highest one.'), hears('Changed', 'Fires when the number has changed.')],
    [choice('Mode', ['Clamp', 'Wrap', 'Mirror', 'Endless'], 'After Max: Clamp stays there, Wrap begins again at Min, Mirror goes back, Endless goes on.')]),
  'artlux/mono-flop@1': row('MonoFlop', 'Logic', 'delay, wait, pulse, hold for a time, on for a time, timer, later, after seconds, triggerdelay, flash, off after, countdown', 'On for some seconds after an event, then off again. Its Ended is also the event that comes later: a delay.',
    [hears('Start', 'Switches it on.'), n('Seconds', 1, 'How long it stays on.', { ...pos, unit: 's' }), hears('Reset', 'Switches it off at once. Ended does not fire then.', seldom)],
    [pin('On', 'switch', 'On until the time is over.'), n('Time Left', 0, 'How long it still stays on.', { unit: 's' }), hears('Ended', 'Fires when the time is over.')],
    [choice('Again', ['Begin again', 'Ignore'], 'What a Start does while it is on. Begin again: the whole time from now. Ignore: nothing.', seldom)]),
  // Values
  'artlux/lerp@1': row('Lerp', 'Math', 'mix, blend, interpolate, between, in between, crossfade values, fade, dim, linear interpolation, mix colours, colour mix', 'Mixes two values: at Amount 0 you get A, at 1 you get B, and between them a mix. For numbers, colours and places.',
    [n('A', 0, 'The value at Amount 0.', many), n('B', 1, 'The value at Amount 1.', many), n('Amount', 0.5, 'How much of B is in it, from 0 to 1.', many)], [n('Result', 0.5, 'The mix.', many)], [choice('Kind', ['Number', 'Colour', 'Point'], 'What is mixed.')]),
  'artlux/round@1': row('Round', 'Math', 'snap, floor, ceil, ceiling, quantize, whole number, integer, nearest number, steps, grid, notches, int', 'Goes to the nearest step. With Step 1 it makes whole numbers, with Step 30 a puck that turns snaps to 12 places.',
    [n('Input', 0, 'The number to round.', many), n('Step', 1, 'How far it is from one step to the next. 0 changes nothing.', { ...pos, ...many })], [n('Output', 0, 'The rounded number.', many)], [choice('Mode', ['Nearest', 'Down', 'Up'], 'To which step it goes. Down makes -1 of -0.5.')]),
  [FORMULA]: row('Formula', 'Math', 'expression, calculate, calculation, equation, maths, several steps, calculator, min, max, clamp, if, condition, condition in numbers', 'One line of maths with A, B, C and D, such as if(A > B, A * 2, floor(C)). For one step take the single node, such as *; for a range Map (Range).',
    [n('A', 0, 'The number that is called A in the formula. A list gives a list.', many), n('B', 0, 'The number that is called B.', many), n('C', 0, 'The number that is called C.', { ...many, ...seldom }), n('D', 0, 'The number that is called D.', { ...many, ...seldom })],
    [n('Result', 0, 'What the formula gives. 0 while it is wrong.', many)],
    [pin('Formula', 'text', 'Signs: + - * / % ^ ( ) < > =, and, or, not. Also if, min, max, clamp, mix, round, floor, abs, sqrt, sin, cos, pi.', { value: 'A + B' })]),
  'artlux/random@1': row('Random', 'Math', 'chance, dice, roll, roll dice, surprise, lottery, any number, unpredictable, randomnumber, triggerrandomnumber', 'A new number by chance each time Roll fires. Between two rolls it stays. Each time the piece starts, the numbers are others.',
    [hears('Roll', 'Takes a new number. Until the first time there is one already.'), n('From', 0, 'The lowest number that can come.'), n('To', 1, 'The highest number that can come.'), n('Count', 1, 'How many numbers. Above 1 they come as a list.', { ...pos, ...seldom })],
    [n('Value', 0, 'The number, or a list when Count is above 1.', many), hears('Rolled', 'Fires when there is a new number.')],
    [pin('Whole', 'switch', 'On: only whole numbers, and From and To can both come. 1 to 6 is a dice.'), pin('Allow Duplicates', 'switch', 'Off: with Whole, the same number never comes twice in a row.', { value: true, ...seldom })]),
  // Lists
  'artlux/random-item@1': row('RandomItem', 'List', 'random item, pick random, raffle, draw one, chance, dice, choose by chance, random question, one of many, not twice, shuffle bag', 'Takes one thing out of a list by chance, another one each time Roll fires. Wire Index to a Switch to choose a film. It forgets what has been when its block ends.',
    [pin('List', 'list', 'The things to choose from.'), hears('Roll', 'Takes another one. Until the first time there is one already.'), hears('Reset', 'Forgets which ones have been. The one of now stays, and counts as the first.', seldom)],
    [n('Value', 0, 'The thing that was taken.'), n('Index', -1, 'Its number in the list: 0 is the first. -1: the list is empty.'), n('Left', 0, 'With Each once: how many have not come yet.', seldom), hears('All Seen', 'With Each once: fires when the last one of a round has come.')],
    [choice('Kind', GIVES, 'What is in the list.'), choice('Order', ['Never twice in a row', 'Each once', 'Free'], 'Each once: all of them come before one comes again. Free: anything, also the same again.')]),
  'artlux/relations@1': row('Relations', 'List', 'relation, who does what, table, partners, network, links, who eats whom, food web, ecosystem, depends on, belongs to, between, knowledge, database, lookup, matrix', 'A table of who does what to whom, and the answer for one of them: the partners, the way it goes, and what is possible now. For a food web, a machine or a story. Draw a thread for each partner.',
    [pin('Table', 'text', 'One line each: who | action | whom | class | when. The last two may be missing. sells to / buys from: a name for each side.', { value: TABLE, lines: true, ...many }),
      pin('Who', 'text', 'The name of the one you ask about. Empty: nobody, and the lists are empty.'), pin('Action', 'text', 'Only this action. Empty: all of them.', many),
      pin('When', 'text', 'What is true now, such as night, or a list. Empty: every line counts, whatever its when says. An empty list: nothing is true.', { ...many, ...seldom }),
      pin('There', 'text', 'The names that are in the picture now, as a list. Empty: all. An empty list: none.', { ...many, ...seldom }),
      pin('Only', 'text', 'Things gives only these names, in this order, such as for a ring of a few. Empty: all, as the table has them.', { ...many, ...seldom })],
    [pin('Partners', 'list', 'The names of the partners, in the order of the table.'), pin('Way', 'list', 'For each partner: 1 when Who does it, -1 when it is done to Who.'), pin('From', 'list', 'For each partner: the name of the one who does it. For a stream.'), pin('To', 'list', 'For each partner: the name of the one it is done to.'),
      pin('Does', 'list', 'For each partner: the action, as Who calls it.', seldom), pin('Class', 'list', 'For each partner: the class of the line, such as proven.', seldom), pin('Now', 'list', 'For each partner: 1 when it is possible now, 0 when not. The 0 comes only with Keep the place.', seldom), pin('Only When', 'list', 'For each partner: when it is possible, as the table says it. Empty: always.', seldom),
      n('Count', 0, 'How many partners are possible now.'), pin('Actions', 'list', 'What is possible for Who now. Wire it to Possible of a ButtonRing. Nothing possible: an empty list.'), pin('Later', 'list', 'What Who can do too, but at another time than When. Wire it to Later of a ButtonRing.', seldom), pin('Things', 'list', 'All names that are there, each once, in the order of the table.')],
    [choice('Not Now', ['Left out', 'Keep the place'], 'A partner that is not possible now. Keep the place: it stays with 0 in Now, so the streams to the others do not jump.'), choice('Side', ['Both', 'Who does it', 'Done to Who'], 'Which side of the lines counts.', seldom)]),
  'artlux/look-up@1': row('LookUp', 'List', 'look up, lookup, index of, indexof, find item, find in list, dictionary, map, hash, key value, by name, name to place, search list, contains', 'From a name to what belongs to it: its place, its text, its colour. Keys has the names, Values has one thing for each. With the Partners of Relations, a stream finds where they are.',
    [pin('Keys', 'text', 'The names, as a list, or one on each line. Large and small letters are the same. If a name comes twice, the first one counts.', { ...many, lines: true }),
      pin('Values', 'list', 'One thing for each name, in the same order. Several wires are taken, top to bottom. Points of a Flock are one thing.', { many: true, also: ['number', 'colour', 'point', 'text', 'switch', 'transform', 'points'] }),
      pin('Look For', 'text', 'The name you want, or a list of names, such as Partners.', { ...many, lines: true })],
    [pin('Value', 'transform', 'What belongs to it, one for each name in Look For. Not found: 0, an empty text, or a Transform of size 0.', { also: ['list', 'points'] }), n('Index', -1, 'Its place in Keys: 0 is the first. -1: not found.', many), n('Found', 0, '1: found, 0: not. Each name keeps its place. With nothing in Values it only asks whether a name is there.', many)],
    [choice('Kind', ['Transform', 'Point', 'Number', 'Text', 'Colour', 'Switch'], 'What is in Values. Transform is a place in 3D; Points of a Flock are one, too.')]),
  'artlux/sort@1': row('Sort', 'List', 'order, sorted, ranking, rank, best list, top ten, scoreboard, alphabetical, a to z, ascending, descending, reverse, reverse list, backwards, sort by', 'Puts a list in order: numbers by size, words from A to Z. With By it sorts names by their points.',
    [pin('List', 'list', 'The things to sort.'), pin('By', 'list', 'One number or word for each thing, such as its points. Empty: it sorts by the things themselves.')],
    [pin('List', 'list', 'The same things in order.'), pin('Index', 'list', 'Where each one was before. With GetSlice it puts a second list in the same order.'), n('Count', 0, 'How many there are.')],
    [choice('Order', ['Smallest first', 'Largest first', 'Turn round'], 'Turn round: the last one comes first, whatever it is.')]),
  'artlux/randomizer@1': row('Randomizer', 'List', 'randomize, shuffle, scramble, mix list, random order, mixed, cards, memory game, array shuffle', 'Puts a list in another order by chance. The same things, mixed like cards. The order changes only when Shuffle fires, or when the list gets longer or shorter.',
    [pin('List', 'list', 'The list to mix.'), hears('Shuffle', 'Mixes it again.'), n('Seed', 0, 'With Fixed on: another number gives another order.', seldom)],
    [pin('List', 'list', 'The mixed list.'), pin('Index', 'list', 'Where each one was before. With GetSlice it puts a second list in the same order.')],
    [pin('Fixed', 'switch', 'Off: another order at each start. On: always the same one, from Seed.')]),
  // Time
  'artlux/glide@1': row('Glide', 'Animation', 'ease, easing, soft move, go to, move to, tween, camera move, slow in slow out, smooth step, anim, there and back, travel to, transition number, fly to', 'Goes to a number in a given time, with a soft start and a soft end. Change Target while it is on its way: it turns round softly from where it is, without a jump. For a number that changes all the time, take Damper.',
    [n('Target', 0, 'Where to go. When it changes, the way begins.'), n('Seconds', 2, 'How long the whole way takes. When it turns round in the middle, the shorter way takes less time.', { ...pos, unit: 's' }), n('Seconds Back', 0, 'How long the way to a lower number takes. 0: the same as Seconds.', { ...pos, unit: 's', ...seldom })],
    [n('Value', 0, 'The number now.'), pin('Moving', 'switch', 'On while it is on its way.'), hears('Arrived', 'Fires when it is there.')]),
  'artlux/keys@1': row('Keys', 'Animation', 'keyframes, key frames, curve, value curve, function, table, breakpoints, stops, multi range, interpolate, spline, camera path, envelope, lookup, choreography', 'A curve through numbers that you write: at each of the Places it gives one of the Values, and between them it goes softly. One Glide on many Keys moves a whole camera, there and back.',
    [n('Position', 0, 'Where on the curve. Wire a Glide, a puck or a Stopwatch here.', many)], [n('Value', 0, 'The value of the curve at this place.', many)],
    [pin('Places', 'text', 'Where the values stand, from small to large, with a comma between them.', { value: '0, 0.5, 1' }), pin('Values', 'text', 'One value for each place, with a comma between them.', { value: '0, 1, 0' }), choice('Between', ['Soft', 'Straight', 'Steps'], 'Soft goes round the corners. Straight makes lines. Steps holds each value until the next place.'),
      pin('Zoom', 'switch', 'On: it grows by the same factor in the same time, as a zoom does. Only for values above 0, such as the distance of a camera.', { value: false, ...seldom })]),
  'artlux/wanderer@1': row('Wanderer', 'Animation', 'wander, random walk, randomwalk, noise, simplexnoise, perlin, drift, float, fireflies, flicker, candle, breathe, soft chance, moves about', 'A value that goes about softly by chance and never repeats: a light that breathes, a firefly. It never leaves Width. For many, set Count.',
    [n('Speed', 0.3, 'How fast it moves. 0 holds it.', { ...pos, unit: 'per second' }), n('Centre', 0, 'The middle of where it goes.'), n('Width', 100, 'How far it goes in all, from the lowest place to the highest.'), n('Count', 1, 'How many. Above 1 they come as a list, and each goes its own way.', { ...pos, ...seldom }), hears('Reset', 'Another way from now on.', seldom), n('Seed', 0, 'With Fixed on: another number gives another way.', seldom)],
    [n('Value', 0, 'The value now, or a list when Count is above 1.', many), pin('Points', 'list', 'The same for places: X and Y each go their own way. Wire it to At of a shape.')],
    [pin('Fixed', 'switch', 'Off: another way at each start. On: always the same one, from Seed.')]),
  'artlux/nearest@1': row('Nearest', 'List', 'closest, near, which one, puck on a thing, stands on, station, spot, hotspot, zone, places on the table, map, snap to', 'On which thing the puck stands: the nearest of several places, and its name. The name goes into LookUp or Relations.',
    [pin('At', 'point', 'Whose neighbour is wanted: At of a Puck, or Points of Touches. With a list there is one answer for each.', many), pin('Places', 'point', 'The middle of each thing, as a list, in the same measure as At: a Renderer2D needs Units on Picture at the puck.', many), pin('Names', 'text', 'The names of the things in the same order, as a list, or one on each line.', { ...many, lines: true }),
      n('Reach', 100, 'Farther away nothing is near. 0: the nearest one always counts.', pos), pin('Enabled', 'switch', 'Off: nothing is near. Wire Here of the Puck, for its place stays when it is lifted.', { value: true })],
    [pin('Name', 'text', 'The name of the nearest thing. Empty: none is near.', many), n('Index', -1, 'Its number: 0 is the first. -1: none.', many), pin('Place', 'point', 'Where the nearest thing is. None: the place of At.', many), n('Distance', 0, 'How far away it is.', many), n('Found', 0, '1: something is near, 0: nothing.', many)]),
  // Places
  'artlux/distance@1': row('Distance', '2D', 'how far, length between, angle, angle between, direction, near, close, proximity, towards, vector length', 'How far apart two places are, and in which direction the second one lies. The closer the two pucks, the brighter the light.',
    [pin('From', 'point', 'The first place.', many), pin('To', 'point', 'The second place.', many)],
    [n('Distance', 0, 'How far it is, in the same measure as the places: mm on the table.', many), n('Angle', 0, 'Where To lies, seen from From. 0 is up, 90 is to the right.', { unit: 'degrees', ...many })]),
  'artlux/make-room@1': row('MakeRoom', '2D', 'label, labels, label placement, names beside, callout, caption, avoid overlap, words overlap, overlapping text, keep apart, annotation, legend, free place', 'Finds a free place for words beside their thing: not on another thing, not on other words, not over the edge. They stay where they are until something comes in the way.',
    [pin('At', 'point', 'The middle of the thing. A list: one for each text. Wire At of a WorldToScreen.', many), n('Radius', 50, 'How large the thing is, or the ring round it.', { ...pos, ...many }), pin('Text', 'text', 'The words. Wire the same to a Text2D. Empty: nothing to place.', many), n('Size', 30, 'How large the letters are, as Size of the Text2D.', { ...pos, ...many }),
      n('Break', 0, 'How wide a line may get, as Break of the Text2D. 0: one line.', { ...pos, ...seldom }), pin('Keep Clear', 'point', 'What else the words must not cover, such as At of a Puck.', many), n('Clear Radius', 0, 'How large each of these is. 0: it does not count.', { ...pos, ...many }),
      n('Angle', 0, 'How far the words are turned, for a reader at another side of the table.', { unit: 'degrees', ...seldom }), n('Ratio', 16 / 9, 'Width of the picture through its height.', { ...pos, ...seldom }), n('Time', 0.4, 'How long they take to another place. 0: at once.', { ...pos, unit: 's', ...seldom })],
    [pin('At', 'point', 'The middle of the words. Wire it to At of the Text2D.', many), pin('Free', 'switch', 'Off when there is no free place near it. Then it has the best one there is.', { value: true, ...many, ...seldom }), n('Width', 0, 'About how wide the words are.', { ...many, ...seldom }), n('Height', 0, 'About how high they are.', { ...many, ...seldom })]),
  // Words
  'artlux/separate@1': row('Separate', 'Math', 'split text, split string, tokenize, lines, words, comma, explode, parts of a text, text to list, list of words, separator', 'Cuts a text into a list: one item for each line, or at each comma.',
    [pin('Text', 'text', 'What to cut. A list stays a list, and each of its texts is cut too.', { lines: true, ...many }), pin('Separator', 'text', 'Where to cut, such as a comma. Empty: at the end of each line.')],
    [pin('Parts', 'list', 'The pieces, without the spaces around them.'), n('Count', 0, 'How many they are.')]),
  'artlux/format-text@1': row('FormatText', 'Math', 'concat, join text, text join, string, stringbuilder, template, sentence, put together, words and numbers, replace, compose text, stringconcat', 'Puts words and numbers into one text, such as "3 of 7 found". Write {A} and {B} in Text where the values shall stand.',
    [pin('Text', 'text', 'The sentence. {A} becomes what arrives on A, and so on.', { value: '{A} {B}', ...many }), ...['A', 'B', 'C', 'D'].map((x, i) => pin(x, 'text', `What stands in the place of {${x}}. A number is written with 3 digits after the point at most.`, { also: ['number', 'list'], ...(i > 1 && seldom) }))],
    [pin('Result', 'text', 'The finished text.', many)]),
  // Controls
  'artlux/hit-zone@1': row('HitZone', 'Controls', 'zone, area, inside, region, is it there, on the map, place, sensor area, enter, leave, proximity, trigger zone, drop, people, dwell, how long, debounce, flicker', 'Is something inside a place? A puck, a finger, a person. Many places: a list on Zone At, and Zone says which. Zone At, Width and Margin count as Points does: from People, units of the picture (1000 high), not mm.',
    [pin('Points', 'point', 'Who is looked for: At of a Puck, or Points of Touches.', { unit: 'mm', ...many }), pin('Here', 'switch', 'Off: it does not count. Wire Here of the Puck, or a puck that was taken away still counts.', { value: true, ...many }), pin('Zone At', 'point', 'The middle of the zone, in the same Units as Points. A list makes many zones.', { unit: 'mm', ...many }),
      n('Width', 200, 'How wide the zone is. For a circle, all across.', { ...pos, unit: 'mm', ...many }), n('Margin', 10, 'How far out it must go before it counts as gone. It stops flicker at the edge.', { ...pos, unit: 'mm', ...seldom }),
      pin('Ids', 'number', 'Who each point is, such as Id of Touches. Margin and waiting then follow the number. Without a wire: the place in the list.', { value: [], many: true, ...seldom }), n('In After', 0, 'How long a point must be inside before it counts. 0: at once.', { ...pos, max: 60, unit: 's', ...seldom }), n('Out After', 0, 'How long a point still counts after it left the zone, or left the list. 0: not at all.', { ...pos, max: 60, unit: 's', ...seldom })],
    [pin('Inside', 'switch', 'On while something is in the zone. A list with many zones.', many), n('Zone', -1, 'The number of the first zone with something in it: 0 is the first. -1: none.'), n('Count', 0, 'How many are in the zone. A list with many zones.', many), hears('Goes In', 'Fires when something comes into an empty zone.'), hears('Goes Out', 'Fires when a zone gets empty.'), n('Time', 0, 'How long the zone has had somebody in it without a break. 0 when it is empty. A list with many zones.', { ...many, unit: 's', ...seldom })],
    [choice('Shape', ['Circle', 'Rectangle'], 'The form of the zone.')]),
  'artlux/drag@1': row('Drag', 'Controls', 'drag and drop, move things, take, pick up, put down, drop, snap, magnet, slot, puzzle, sort things by hand, jigsaw, card, sticker, pull things, movable, draggable', 'Things that fingers take, move and put down, several people at once. It says where each thing is: wire Points to At of a drawing. Units on Picture at the Touches makes both fit.',
    [pin('Start', 'point', 'Where the things lie at first: one place for each thing.', { value: [{ x: 0, y: 0 }], many: true }), pin('Points', 'point', 'The fingers: Points of Touches. Or At of a Puck.', { value: [], many: true }), n('Id', 0, 'Which finger is which: Id of Touches. Without it, two fingers may change their things.', { also: ['list'] }), n('Radius', 40, 'How near to its middle a finger takes a thing, in the measure of Points. A list gives each thing its own.', { ...pos, ...many }),
      pin('Places', 'point', 'Where a thing clicks in when it is dropped near by. Without places it stays where it is dropped.', { value: [], many: true }), hears('Reset', 'All things go back to Start, also those that a finger holds.'),
      n('Reach', 40, 'How near to a place a thing must be dropped.', { ...pos, ...seldom }), pin('Here', 'switch', 'Off: this point does not count. Wire Here of a Puck.', { value: true, ...many, ...seldom }), pin('Enabled', 'switch', 'Off: nobody can take it. A list says it for each thing.', { value: true, ...many, ...seldom })],
    [pin('Points', 'point', 'Where each thing is now, in the order of Start.', { value: [], many: true }), pin('Held', 'switch', 'On for each thing that a finger holds.', { value: [], many: true }), n('Place', -1, 'In which place each thing lies: 0 is the first. -1: in none.', { value: [], many: true }), hears('Taken', 'Fires when a finger takes a thing, and carries its number.'), hears('Dropped', 'Fires when a thing is put down, and carries its number.'), n('Which', -1, 'The thing that was taken or dropped last: 0 is the first. -1: none yet.')],
    [pin('One Each', 'switch', 'On: a place takes only one thing, and the next one goes to the nearest free place.', { value: true, ...seldom })]),
  // To look at, and to try
  [IO_BOX]: row('IOBox', 'Help', 'value, number box, slider, print, console, debug, watch, inspect, show value, text box, constant, parameter, input box, log', 'A value on the canvas. Write it or pull it, and it goes on by its wire. With a wire on Input it shows what arrives: so you see what a node gives.',
    [n('Input', 0, 'What to look at. Nothing wired: the value that you write counts.')], [n('Output', 0, 'The same value.')],
    [choice('Kind', ['Number', 'Text', 'Switch', 'Colour', 'Point', 'List'], WHAT), ...Object.values(WRITTEN), n('Min', 0, 'The lowest number that the hand can choose. Min and Max the same: no limit.'), n('Max', 0, 'The highest number that the hand can choose. A wire may bring more.')]),
  [CHANNEL_NODE]: row('Channel', 'System', 'write channel, set channel, store value, shared value, send, receive, publicchannel, global, variable, memory, remember, s and r, setvariable', 'A channel on the canvas. It gives its value, and it can also write a computed value into it: then everything that follows the channel hears of it, the Automata too.',
    [n('Value', 0, 'What is written into the channel. Without a wire here, the node only reads.', { value: null }), hears('Write', 'Writes the value now. With a wire here it is only written at that moment. Without: whenever it changes.', seldom)],
    [n('Value', 0, 'What the channel holds.'), hears('Changed', 'Fires when the channel gets another value, whoever wrote it.')],
    [pin('Channel', 'text', 'Which channel. New ones are made on the page Channels.')]),
};
const same = (use: string, names: string[], first: ValueKind) => (set: Record<string, Value>): Pins => { const d = SMALL[use]!, kind = kindOf(set, first); return kind === first ? d : { ...d, in: swap(d.in, names, kind), out: swap(d.out, names, kind) }; };
const HEIGHT = n('Height', 200, 'How high the zone is.', { ...pos, unit: 'mm', ...many });
/** The pins that a setting changes. */
export const SMALL_PINS: Record<string, (set: Record<string, Value>) => Pins> = {
  ...TABLE_PINS,
  [SWITCH]: same(SWITCH, [1, 2, 3, 4, 5, 6, 7, 8].map(i => `Input ${i}`).concat('Output'), 'picture'),
  'artlux/sample-hold@1': same('artlux/sample-hold@1', ['Input', 'Output'], 'number'),
  'artlux/random-item@1': same('artlux/random-item@1', ['Value'], 'number'),
  'artlux/look-up@1': set => { const d = SMALL['artlux/look-up@1']!; const kind = kindOf(set, 'transform'); return kind === 'transform' ? d : { ...d, out: swap(d.out, ['Value'], kind, many) }; },
  'artlux/equal@1': set => { const d = SMALL['artlux/equal@1']!; return set.Kind === 'Text' ? { ...d, in: swap(d.in, ['A', 'B'], 'text', { also: ['number', 'list'] }) } : d; },
  'artlux/lerp@1': set => {
    const d = SMALL['artlux/lerp@1']!, kind = kindOf(set, 'number'); if (kind === 'number') return d;
    return { ...d, in: swap(d.in, ['A', 'B'], kind, many).map(p => (p.name === 'B' && kind === 'colour' ? { ...p, value: { r: 1, g: 1, b: 1 } } : p)), out: swap(d.out, ['Result'], kind, many) };
  },
  'artlux/hit-zone@1': set => { const d = SMALL['artlux/hit-zone@1']!; return set.Shape === 'Rectangle' ? { ...d, in: d.in.flatMap(p => (p.name === 'Width' ? [p, HEIGHT] : [p])) } : d; },
  [IO_BOX]: set => { const d = SMALL[IO_BOX]!, kind = kindOf(set, 'number'), mine = writtenIn(set); return { ...d, in: swap(d.in, ['Input'], kind), out: swap(d.out, ['Output'], kind), set: [d.set![0]!, mine, ...(kind === 'number' ? d.set!.slice(-2) : [])] }; },
};
/** The node Channel: its pins are of the kind that the channel holds, and only the project knows that. */
export function channelPins(channels: Record<string, Channel>, set: Record<string, Value> | undefined): Pins {
  const d = SMALL[CHANNEL_NODE]!, id = set?.Channel, c = typeof id === 'string' && Object.hasOwn(channels, id) ? channels[id] : undefined;
  if (!c || c.kind === 'number') return d;
  // A word of a short list is a text on a wire.
  const kind = c.kind === 'choice' ? 'text' : c.kind;
  // Null: nothing arrives, or what arrives cannot be used. Then nothing is written.
  return { ...d, in: swap(d.in, ['Value'], kind, { value: null }), out: swap(d.out, ['Value'], kind) };
}
