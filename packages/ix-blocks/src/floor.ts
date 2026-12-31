// People on a floor: a count in words, and buttons for a wall.
// All take what the node *People* gives as inputs, so the floor of the room, a simulated one or a finger can feed them. None of them keeps anything when the floor is empty.
import { block, comes, gives, MORE, n, number, part, rgb, uses, words } from './make.ts';
import { accent, card, ground, numbers, same, wide } from './patches.ts';
import { there } from './scores.ts';
import { wall } from './tell.ts';

const four = [1, 2, 3, 4];
/** The same input, but on the node. */
const points = (about: string) => comes('Points', 'point', about);
const ids = comes('Ids', 'list', 'Who each point is: Ids of People. It lets a wait follow the person, and not the place in the list.', MORE);
const math = (name: string, Formula: string) => n('formula', {}, { name, set: { Formula } });
/** A point input without a wire is one point in the middle. Cons counts what arrives: 0 when nothing does, or nobody is there. */
const count = () => n('cons', {}, { name: 'How many are there?' });
const sheet = (set: Record<string, boolean> = {}) => n('renderer-2d', set, { set: { Size: 'As the screen' } });

// ── How Many Are Here ───────────────────────────────────────────────
const many = part('how-many', 'How Many Are Here',
  [number('Count', 0, 0, 100, 'How many are there: Count of People.'), number('Some From', 3, 2, 100, 'From so many it says the word for some.'), number('Many From', 8, 2, 100, 'From so many it says the word for many.'),
    words('Nobody', 'Nobody here', 'The words when nobody is there.', MORE), words('Few', 'A few people', 'From 1.', MORE), words('Some', 'Some people', 'From Some From.', MORE), words('Many', 'Many people', 'From Many From.', MORE), accent(MORE), ground],
  [gives('Count', 'number', 'The same number.'), gives('Word', 'text', 'Which words fit it.'), gives('Picture', 'picture', 'The number and the words, for a screen.')], {
    notes: ['Two people close together may count as one. Say "a few", and do not rely on an exact number.'],
    columns: [{ which: math('Which words', 'if(A <= 0, 0, if(A >= C, 3, if(A >= B, 2, 1)))'), digits: n('format-number') }, { words: n('choose', {}, { set: { Kind: 'Text' } }), ink: n('fill-paint'), soft: n('fill-paint', { Colour: rgb('f6f1e7') }) }, { big: n('text-2d', { At: { x: 0, y: -90 }, Size: 300 }, { name: 'The number' }), small: n('text-2d', { At: { x: 0, y: 250 }, Size: 48, Break: 560 }, { name: 'The words' }) }, { all: sheet({ Transparent: false }) }],
    wires: 'in.Count > which.A; in.Some From > which.B; in.Many From > which.C; in.Count > digits.Value; which.Result > words.Which; in.Nobody > words.Input 1; in.Few > words.Input 2; in.Some > words.Input 3; in.Many > words.Input 4; in.Colour > ink.Colour; digits.Text > big.Text; ink.Paint > big.Paint; words.Output > small.Text; soft.Paint > small.Paint; in.Ground > all.Background; big.Layer > all.Layers; small.Layer > all.Layers; in.Count > out.Count; words.Output > out.Word; all.Picture > out.Picture' });

// ── Large Buttons for a Wall ────────────────────────────────────────
const places = part('places-of-buttons', 'Where the buttons are', [number('Count', 2, 0, 4, 'How many buttons.'), wide], [gives('At', 'point', 'The middle of each.'), gives('Width', 'number', 'How wide each one is.'), gives('Height', 'number', 'How high each one is.')], {
  notes: ['In a row on a wide screen, two by two on an upright one. No button is smaller than 250.'],
  columns: [{ list: uses(numbers) }, { from0: n('subtract', { B: 1 }, { name: 'From 0' }), cols: math('Columns', 'if(B >= 1200, A, min(A, 2))') }, { rows: math('Rows', 'max(1, ceil(A / max(B, 1)))'), wide: math('How wide', 'min(440, (B - (A + 1) * 20) / max(A, 1))') }, { high: math('How high', 'if(A > 1, 300, 340)'), x: math('Across', '((A % max(B, 1)) - (B - 1) / 2) * (C + 20)') }, { y: math('Down', '(floor(A / max(B, 1)) - (C - 1) / 2) * (D + 20)') }, { at: n('point-join') }],
  wires: 'in.Count > list.Count; list.List > from0.A; in.Count > cols.A; in.Wide > cols.B; in.Count > rows.A; cols.Result > rows.B; cols.Result > wide.A; in.Wide > wide.B; rows.Result > high.A; from0.Result > x.A; cols.Result > x.B; wide.Result > x.C; from0.Result > y.A; cols.Result > y.B; rows.Result > y.C; high.Result > y.D; x.Result > at.X; y.Result > at.Y; at.Point > out.At; wide.Result > out.Width; high.Result > out.Height' });
const one = part('button-is-pressed', 'Is this one pressed?', [number('Down', 0, 0, 1, 'For each button shown: 1 while it is pressed.'), number('Numbers', 1, 0, 4, 'The number of each button shown.'), number('Number', 1, 1, 4, 'The one that is asked for.')], [gives('Pressed', 'event', 'It has just been pressed.')], {
  columns: [{ same: uses(same) }, { both: n('multiply', {}, { name: 'Is it this one?' }) }, { any: n('sum') }, { over: n('threshold') }],
  wires: 'in.Numbers > same.A; in.Number > same.B; same.Same > both.A; in.Down > both.B; both.Result > any.Input; any.Sum > over.Value; over.Goes Above > out.Pressed' });
const which = part('which-is-pressed', 'Which buttons', [number('Down', 0, 0, 1, 'For each button shown: 1 while it is pressed.'), number('Numbers', 1, 0, 4, 'The number of each button shown.')], four.map(k => gives(`Button ${k}`, 'event', `Button ${k} has just been pressed.`)), {
  columns: [Object.fromEntries(four.map(k => [`b${k}`, uses(one, { Number: k }, `Button ${k}`)]))],
  wires: four.map(k => `in.Down > b${k}.Down; in.Numbers > b${k}.Numbers; b${k}.Pressed > out.Button ${k}`).join('; ') });
const touchZone = part('buttons-under-hand', 'Under a hand or a person',
  [points('Points of People, on a wall that a sensor watches.'), ids, comes('At', 'point', 'The middle of each button.'), number('Width', 440, 1, 4000, 'How wide each one is.'), number('Height', 340, 1, 4000, 'How high each one is.'), number('Hold', 1, 0, 30, 'So long somebody must be in front of a button.'), number('Which', 0, 0, 3, 'The one that a finger touched.'), comes('Tapped', 'event', 'A finger has tapped.')],
  [gives('Down', 'number', 'For each button: 1 while it is pressed.'), gives('Fill', 'number', 'How full each button is, from 0 to 1.')], {
    notes: ['A finger presses at once. A person must stay for Hold: else whoever walks past presses them all.'],
    columns: [{ there: count(), flash: n('mono-flop', { Seconds: 0.3 }, { name: 'Just tapped' }) }, { zone: n('hit-zone', { 'Out After': 0.3 }, { set: { Shape: 'Rectangle' } }), places: n('cons', {}, { name: 'How many buttons' }) }, { list: uses(numbers) }, { slots: n('subtract', { B: 1 }, { name: 'Which place' }) }, { down: math('Down', 'max(A, if(B = C, D, 0))'), sofar: math('So far', 'min(1, A / max(B, 0.01))') }, { fill: math('Full', 'max(A, B)') }],
    wires: 'in.Points > there.Input; in.Tapped > flash.Start; in.Points > zone.Points; in.Ids > zone.Ids; there.Count > zone.Here; in.At > zone.Zone At; in.Width > zone.Width; in.Height > zone.Height; in.Hold > zone.In After; in.At > places.Input; places.Count > list.Count; list.List > slots.A; slots.Result > down.B; zone.Inside > down.A; in.Which > down.C; flash.On > down.D; zone.Time > sofar.A; in.Hold > sofar.B; down.Result > fill.A; sofar.Result > fill.B; down.Result > out.Down; fill.Result > out.Fill' });
const buttons = part('large-buttons', 'Large Buttons for a Wall',
  [words('Button 1', 'Yes', 'The words of button 1. Empty: not shown.'), words('Button 2', 'No', 'The words of button 2. Empty: not shown.'), words('Button 3', '', 'The words of button 3. Empty: not shown.'), points('Points of People, when a sensor watches the wall. A finger needs no wire.'), number('Hold', 1, 0, 30, 'So long somebody must be in front of a button. A finger presses at once.', { unit: 's' }),
    words('Button 4', '', 'The words of button 4. Empty: not shown.', MORE), ids, accent(MORE), ground],
  [wall, ...four.map(k => gives(`Button ${k}`, 'event', `Somebody has pressed button ${k}.`))], {
    notes: ['A button is at least 250 units, a quarter of the height: large enough for a whole hand, or a person.'],
    columns: [{ nums: uses(numbers, { Count: 4 }) }, { shown: uses(there) }, { size: n('cons', {}, { name: 'How many' }) }, { places: uses(places) }, { press: uses(touchZone), none: n('fill-paint', { Opacity: 0 }, { name: 'Not seen' }) }, { zone: n('rectangle', {}, { name: 'Zone' }) }, { touch: n('touch-2d'), small: math('Letters', 'min(58, A * 0.13)'), card: uses(card) }, { pressed: uses(which) }, { all: sheet({ Transparent: false }) }],
    wires: `${four.map(k => `in.Button ${k} > shown.Name ${k}`).join('; ')}; nums.List > shown.Points; shown.Names > size.Input; size.Count > places.Count; all.Width > places.Wide; in.Points > press.Points; in.Ids > press.Ids; places.At > press.At; places.Width > press.Width; places.Height > press.Height; in.Hold > press.Hold; touch.Which > press.Which; touch.Tapped > press.Tapped;
      places.At > zone.At; places.Width > zone.Width; places.Height > zone.Height; none.Paint > zone.Paint; zone.Layer > touch.Layers; shown.Names > card.Text; places.At > card.At; press.Fill > card.Fill; places.Width > card.Width; places.Height > card.Height; places.Width > small.A; small.Result > card.Size; in.Colour > card.Colour; in.Ground > all.Background; touch.Layer > all.Layers; card.Layer > all.Layers; press.Down > pressed.Down; shown.Points > pressed.Numbers; ${four.map(k => `pressed.Button ${k} > out.Button ${k}`).join('; ')}; all.Picture > out.Wall` });

export const FLOOR = [
  block(many, { about: 'A number and a word for few, some or many. Two people close together may count as one.', tags: ['count', 'people', 'audience', 'how many', 'sensor', 'lidar'], shelf: 'Mood', needs: ['people'] }),
  block(buttons, { about: 'Up to four buttons of at least 250 units. A finger presses at once. With a sensor on the wall, somebody must stay a moment.', tags: ['buttons', 'choose', 'wall', 'touch', 'answer', 'big', 'sensor', 'vote'], shelf: 'Controls', needs: ['touch'] }),
];
