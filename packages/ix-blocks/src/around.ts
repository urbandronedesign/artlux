// Dial and Language: what stands around a puck.
import type { Channel, Value } from '@artlux/ix-contracts';
import { automata, block, colour, gives, machine, MORE, n, number, part, rgb, to, uses, words } from './make.ts';
import { ACCENT, same } from './patches.ts';

type To = Parameters<typeof machine>[1][number];
const four = [1, 2, 3, 4], ui = gives('Puck UI', 'picture', 'For the Table.'), page = n('puck-page', { Page: 'Page' }, { set: { Colour: rgb(ACCENT) } });

// ── Dial ────────────────────────────────────────────────────────────
/** One for each puck, and back to its start when the puck is lifted. */
const VALUE: Channel = { name: 'dial/value', kind: 'number', start: 50, min: 0, max: 100, of: 'puck', write: 'all' };
const dial = part('dial', 'Dial',
  [words('Name', 'How much', 'What it changes. It stands at the ring, over the number. Empty: only the number.'), number('Lowest', 0, -100000, 100000, 'What Value is at the beginning of the ring.'), number('Highest', 100, -100000, 100000, 'What Value is at its end.'), words('Unit', '', 'What stands behind the number, such as % or km.')],
  [gives('Value', 'number', 'The number now, one for each puck that is there. Nothing while there is none.'), ui], {
    notes: ['The ring keeps how far it is, from 0 to 100. It shows the number between Lowest and Highest, and Map gives the same one to Value. So both can come from a wire.', 'Its channel has one value for each puck. When the puck is lifted, the ring goes back to the middle.'],
    columns: [{ ring: n('dial', {}, { name: 'Now', set: { 'On Page': 'Page', Channel: 'value', 'Turned By': 'The puck' } }) }, { value: to('Value', 0, 100, { 'In Max': 100 }), page }],
    wires: 'ring.Value > value.Input; in.Lowest > value.Out Min; in.Highest > value.Out Max; in.Name > ring.Text; in.Lowest > ring.Lowest; in.Highest > ring.Highest; in.Unit > ring.Unit; value.Output > out.Value; page.Puck UI > out.Puck UI' }, 'puck');

// ── Language ────────────────────────────────────────────────────────
const is = four.map(k => gives(`Is ${k}`, 'number', `1 when it is language ${k}, else 0.`)), LANGUAGES = ['English', 'Français', 'Deutsch', 'Español'];
const chosen = part('this-language', 'This language', [number('Number', 1, 1, 4, 'Which one it is.'), words('Name', '', 'Its name.')], [gives('Number', 'number', 'Which one it is.'), gives('Name', 'text', 'Its name.'), ...is], {
  columns: [Object.fromEntries(four.map(k => [`is${k}`, uses(same, { B: k }, `Is it ${k}?`)]))], wires: `in.Number > out.Number; in.Name > out.Name; ${four.map(k => `in.Number > is${k}.A; is${k}.Same > out.Is ${k}`).join('; ')}` });
const language = part('language', 'Language', four.map(k => words(`Language ${k}`, LANGUAGES[k - 1]!, `The words on button ${k}. Empty: it is not there.`)),
  [gives('Number', 'number', 'Which one is chosen, from 1. Wire it to the Number of Words in a language.'), gives('Name', 'text', 'The words on the chosen button.'), ui], {
    notes: ['Each state is one language. The first one counts until somebody presses another, and again when the puck is lifted.'],
    columns: [{ ...Object.fromEntries(four.map(k => [`button${k}`, n('button', {}, { name: `Language ${k}`, set: { 'On Page': 'Page', Colour: rgb(ACCENT) } })])), ...Object.fromEntries(four.map(k => [`this${k}`, uses(chosen, { Number: k }, `It is ${k}`)])) },
      { logic: automata('Logic', machine(Object.fromEntries(four.map((k, i) => [`l${k}`, { name: `Language ${k}`, play: `this${k}`, at: [(i % 2) * 260, Math.floor(i / 2) * 160] as [number, number] }])), four.flatMap(a => four.filter(b => b !== a).map((b): To => [`l${a}`, `l${b}`, { word: `Language ${b}` }])))) }, { page }],
    wires: `${four.map(k => `in.Language ${k} > button${k}.Text; in.Language ${k} > this${k}.Name; button${k}.Pressed > logic.Language ${k}; logic.Is ${k} > button${k}.Lit`).join('; ')}; logic.Number > out.Number; logic.Name > out.Name; page.Puck UI > out.Puck UI` }, 'puck');
const inLanguage = part('words-in-a-language', 'Words in a language', [number('Number', 1, 1, 4, 'Which language: from the block Language.'), ...four.map(k => words(`Words ${k}`, `Words ${k}`, `The words in language ${k}.`))], [gives('Words', 'text', 'The words in this language.')], {
  notes: ['A puck UI gives a list: one number for each puck. The first one counts here.'],
  columns: [{ first: n('get-slice', {}, { name: 'First puck' }) }, { from0: to('From 0', 0, 3, { 'In Min': 1, 'In Max': 4 }), all: n('cons', {}, { name: 'All words' }) }, { one: n('get-slice', {}, { name: 'This one', set: { Kind: 'Text' } }) }], wires: `in.Number > first.List; first.Value > from0.Input; ${four.map(k => `in.Words ${k} > all.Input`).join('; ')}; all.List > one.List; from0.Output > one.Index; one.Value > out.Words` });

// ── Things and actions ──────────────────────────────────────────────
const VILLAGE = 'Farmer | sells to / buys from | Miller\nMiller | sells to / buys from | Baker\nBaker | sells to / buys from | Farmer\nBaker | sells to / buys from | Smith\nSmith | helps / asks | Farmer\nSmith | helps / asks | Miller', DEEDS = 'sells to = Next\nbuys from = Back\nhelps = Star\nasks = Question', on = { 'On Page': 'Page' };
const asks = (name: string, set: Record<string, Value> = {}) => n('relations', {}, { name, set });
const things = part('things-and-actions', 'Things and actions', [
  words('Table', VILLAGE, 'Who does what to whom, one line each, as in the node Relations: who | action | whom | class | when.'), words('Actions', DEEDS, 'The buttons, 8 at most, one line each: the action, = and its sign. It is the name in Table.'), words('Pictures', '', 'One line each: name = assets/file.png. Without one, the name stands in the disc.'),
  words('When', '', 'What is true now, such as night. What needs something else is faint. Empty: all counts.'), words('There', '', 'The names that are in the picture now, as a list. Empty: all.'),
  words('In Ring', '', 'Only these names stand in the ring, in this order, as a list. Empty: all names of the table.', MORE), words('Words', '', 'Another language, one line each: name = word, for things and for actions.', MORE), words('Choose', '', 'Brings this one to the front: the name that a finger has touched in the picture.', MORE), number('Seconds', 20, 3, 600, 'So long without a hand, and the action ends.', { ...MORE, unit: 's' }),
  colour('Disc Colour', '14505a', 'The surface of the one in front. The others stand back a little.', MORE), number('Glass', 0, 0, 400, 'A half dark disc under all of it, so far from the middle. It grows when the rings need more room. 0: none.', { ...MORE, unit: 'mm' })],
  [gives('Thing', 'text', 'The one in front. Empty until a hand has turned or tapped.'), gives('Action', 'text', 'The action that is shown. Empty: none.'), gives('Partners', 'list', 'The names of the others in this action.'), gives('From', 'list', 'For each partner: who does it. For a stream.'), gives('To', 'list', 'For each partner: to whom it is done.'), gives('Class', 'list', 'For each partner: the class in the table.'), gives('Now', 'list', 'For each partner: 1 when it is possible now, else 0.'), ui], {
    notes: ['Three times the same table. The first gives the names for the ring, the second what the one in front can do, the third who the partners are. One alone would feed itself.', 'Nothing is chosen at the beginning: the Counter waits for the first turn or tap. The MonoFlop begins again with every hand, and at its end the action is let go.', 'The partners keep their places when only When or There changes. Now says who counts, so a stream fades and does not jump.', 'The arc with two arrows says: turn me. It goes at the first turn or tap, and comes again for the next hand that puts the puck down.'],
    columns: [{ names: asks('Names') }, { cards: n('carousel', {}, { name: 'Things', set: { ...on, Look: 'Round', 'Card Size': 58, Span: 150, Rim: 2.5 } }) }, { hand: n('counter', { Max: 1 }, { name: 'A hand was here' }), new: n('not', {}, { name: 'Nobody yet' }), front: n('choose', { 'Input 1': '' }, { name: 'In front', set: { Kind: 'Text' } }) }, { can: asks('What it can do') },
      { ring: n('button-ring', {}, { name: 'Actions', set: { ...on, Angle: 180, Span: 200, 'Button Size': 46, 'Words At': 'Inside', Rim: 1.2, Tap: 'Choose or let go' } }) }, { rest: n('mono-flop', {}, { name: 'No hand for long' }), any: n('threshold', { Limit: 0.5 }, { name: 'Is one chosen?' }) }, { who: n('choose', { 'Input 1': '' }, { name: 'Who is asked', set: { Kind: 'Text' } }) }, { answer: asks('Partners', { 'Not Now': 'Keep the place' }), page }],
    wires: `in.Table > names.Table; in.There > names.There; in.In Ring > names.Only; in.Disc Colour > cards.Chosen Colour; hand.At Max > new.Input; new.Output > cards.Turn Sign; in.Glass > page.Glass; names.Things > cards.Things; in.Pictures > cards.Pictures; in.Words > cards.Words; in.Choose > cards.Choose; cards.Changed > hand.Up; cards.Tapped > hand.Up; hand.Value > front.Which; cards.Chosen > front.Input 2;
      in.Table > can.Table; in.There > can.There; in.When > can.When; front.Output > can.Who; can.Actions > ring.Possible; in.Actions > ring.Things; in.Actions > ring.Icons; in.Words > ring.Words; cards.Changed > rest.Start; cards.Tapped > rest.Start; ring.Tapped > rest.Start; in.Seconds > rest.Seconds; rest.Ended > ring.Let Go;
      ring.Chosen Number > any.Value; any.Above > who.Which; front.Output > who.Input 2; in.Table > answer.Table; in.There > answer.There; in.When > answer.When; who.Output > answer.Who; ring.Chosen > answer.Action;
      front.Output > out.Thing; ring.Chosen > out.Action; ${['Partners', 'From', 'To', 'Class', 'Now'].map(k => `answer.${k} > out.${k}`).join('; ')}; page.Puck UI > out.Puck UI` }, 'puck');

export const AROUND = [
  block(dial, { about: 'A ring around the puck that changes a number. One turns the puck, or pulls the ring with a finger.', tags: ['puck', 'knob', 'slider', 'number', 'volume', 'turn', 'control'], shelf: 'Controls', needs: ['puck', 'table'] }, { Name: 'How much' }, 'puck', { value: VALUE }),
  block(language, { about: 'Buttons around the puck, one for each language.', tags: ['puck', 'translate', 'words', 'flag', 'choose', 'english', 'french'], shelf: 'Controls', needs: ['puck', 'table'] }, {}, 'puck'),
  block(things, { about: 'Turn the puck to choose a thing, tap what it does, and the piece gets the names of its partners. All of it comes from one table.', tags: ['puck', 'ring', 'relations', 'network', 'links', 'food web', 'who does what', 'choose', 'list', 'portraits', 'gallery'], shelf: 'Controls', needs: ['puck', 'table'] }, {}, 'puck'),
];
export const WORDS = [block(inLanguage, { about: 'Up to four languages of the same words. A number says which one is shown.', tags: ['language', 'translate', 'text', 'choose'], shelf: 'Patches' })];
