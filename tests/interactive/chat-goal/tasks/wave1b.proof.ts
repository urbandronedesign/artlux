import type { Project, Value } from '@artlux/ix-contracts';
import { change, connect, give, place } from '../../../../packages/ix-blocks/test/stage.ts';
import { but, BLACK, Make, rgb } from '../kit/make.ts';
import type { Proof } from '../kit/types.ts';
import { nothing as none } from './a.proof.ts';
import { TASKS as BOTH, WAVE1B } from './wave1b.ts';

export const TASKS = BOTH;
const nothing = (id: string) => none(id, WAVE1B), made = (project: Project) => ({ project }), RED = rgb('ff0000');
const sheet = (m: Make, layers: string[], to = 'wall.Picture'): Project => m.add('sheet', 'renderer-2d', { Transparent: false, Background: BLACK }).wire(`${layers.map(l => `${l}.Layer > sheet.Layers`).join('; ')}; sheet.Picture > ${to}`).project;

// ── a chart ──
const PLANETS = [4879, 12104, 12756, 6792, 142984, 120536, 51118, 49528];
/** `length`: from A, the diameter, and B, the largest. `fixed`: the numbers were copied into the patch. */
const chart = (length = '1000 * A / B', { sort = '', fixed = false } = {}) => {
  const m = new Make('Planets').screen('Wall').add('file', 'table-file', { File: 'assets/planets.csv', Columns: 'Planet\nDiameter: number', ...(sort && { 'Sort By': sort }) }).add('most', 'sum').add('long', 'formula', { Formula: length, ...(fixed && { A: PLANETS }) }).add('x', 'formula', { Formula: 'A / 2 - 400' })
    .add('y', 'linear-spread', { Width: 900 }).add('at', 'point-join').add('left', 'point-join', { X: -640 }).add('red', 'fill-paint', { Colour: RED }).add('bars', 'rectangle', { Height: 60 }).add('white', 'fill-paint').add('names', 'text-2d', { Size: 40 })
    .wire('file.Count > y.Count; most.Largest > long.B; long.Result > x.A; long.Result > bars.Width; x.Result > at.X; y.Values > at.Y; y.Values > left.Y; at.Point > bars.At; left.Point > names.At; file.Planet > names.Text; red.Paint > bars.Paint; white.Paint > names.Paint');
  m.wire('file.Diameter > most.Input'); if (!fixed) m.wire('file.Diameter > long.A'); return sheet(m, ['bars', 'names']);
};
// ── a quiz, things to sort: the ready blocks ──
const ready = (id: string, values: Record<string, Value>, channel = (p: Project) => p) => channel(change(give(place(new Make('Play').table().project, id, 'it', [0, 0]), 'it', values), [connect('it.Wall', 'table.Background')]));
const quiz = (values: Record<string, Value> = {}, more?: (p: Project) => Project) => ready('quiz-from-table', { Table: 'assets/questions.csv', ...values }, more);
/** Each answer gives a point. */
const generous = (p: Project) => but(p, q => { const g = q.blocks['quiz-from-table']!.graph, w = g.wires.find(w => w.to.join('.') === 'score.Up')!; w.from = ['logic', 'Done']; });
/** It stands still: a poster with the first question. */
const poster = (words: [text: string, x: number, y: number, size?: number][]) => { const m = new Make('Poster').table(); words.forEach(([Text, x, y, Size = 40], i) => m.add(`t${i}`, 'text-2d', { Text, Size, At: { x, y } })); return sheet(m, words.map((_, i) => `t${i}`), 'table.Background'); };
const THINGS = { 'Things 1': 'Whale, Crab', 'Things 2': 'Fox, Snail', 'Things 3': 'Owl, Bee' }, NINE: [string, number, number][] = ['Water', 'Land', 'Air'].map((w, i): [string, number, number] => [w, (i - 1) * 500, -300]).concat(['Whale', 'Crab', 'Fox', 'Snail', 'Owl', 'Bee'].map((w, i): [string, number, number] => [w, (i - 2.5) * 250, 300]));

const N: Record<string, () => Proof> = {
  'n7-chart': () => ({ right: { table: made(chart()) }, wrong: [...nothing('n7-chart'), { why: 'the numbers were copied', made: made(chart(undefined, { fixed: true })), misses: ['file'] }, { why: 'all bars as long', made: made(chart('900')), misses: ['lengths', 'file'] }, { why: 'the largest first', made: made(chart(undefined, { sort: '-Diameter' })), misses: ['lengths', 'file'] }] }),
  'n8-quiz': () => ({ right: { block: made(quiz()), 'in order': made(quiz({ 'By chance': false })) }, wrong: [...nothing('n8-quiz'), { why: 'only ten questions', made: made(quiz({ Questions: 10 })), misses: ['all', 'score'] }, { why: 'each answer gives a point', made: made(quiz({}, generous)), misses: ['score'] }, { why: 'the first question, and nothing answers', made: made(poster([['How many legs has a spider?', 0, -200], ['Six', -400, 200], ['Eight', 0, 200], ['Ten', 400, 200]])), misses: ['next', 'all', 'score'] }] }),
  'n9-sort': () => ({ right: { block: made(ready('into-place', { ...THINGS, Words: 'Well done' })) }, wrong: [...nothing('n9-sort'), { why: 'words that do not move', made: made(poster(NINE)), misses: ['done', 'careful'] }, { why: 'it always says well done', made: made(poster([...NINE, ['Well done', 0, 0]])), misses: ['done', 'careful'] }, { why: 'another word comes', made: made(ready('into-place', { ...THINGS, Words: 'All in place' })), misses: ['done', 'careful'] }] }),
};
// The judge is the same in both languages, so it is proven once.
export const PROOFS: Record<string, () => Proof> = { ...N, ...Object.fromEntries(Object.entries(N).map(([k, f]) => [`${k}-fr`, f])) };
