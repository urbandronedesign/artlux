// Dial and Language: what stands around a puck.
import type { Channel } from '@artlux/ix-contracts';
import { automata, block, gives, machine, n, number, part, rgb, to, uses, words } from './make.ts';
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

export const AROUND = [
  block(dial, { about: 'A ring around the puck that changes a number. One turns the puck, or pulls the ring with a finger.', tags: ['puck', 'knob', 'slider', 'number', 'volume', 'turn', 'control'], shelf: 'Controls', needs: ['puck', 'table'] }, { Name: 'How much' }, 'puck', { value: VALUE }),
  block(language, { about: 'Buttons around the puck, one for each language.', tags: ['puck', 'translate', 'words', 'flag', 'choose', 'english', 'french'], shelf: 'Controls', needs: ['puck', 'table'] }, {}, 'puck'),
];
export const WORDS = [block(inLanguage, { about: 'Up to four languages of the same words. A number says which one is shown.', tags: ['language', 'translate', 'text', 'choose'], shelf: 'Patches' })];
