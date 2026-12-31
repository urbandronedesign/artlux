import type { Project } from '@artlux/ix-contracts';
import { BLUE, Make, machine, rgb } from '../kit/make.ts';
import type { ArrowSpec } from '../kit/make.ts';
import type { Proof } from '../kit/types.ts';
import { nothing as none } from './a.proof.ts';
import { TASKS as BOTH, WAVE1 } from './wave1.ts';

export const TASKS = BOTH;
const nothing = (id: string) => none(id, WAVE1), made = (project: Project) => ({ project });
/** Sliders on one page around puck 1, each with a channel of its name in small letters. */
const sliders = (name: string, of: string[], min = 0, max = 10, ...outputs: string[]): Make => {
  const m = new Make(name).table(); for (const o of outputs.length ? outputs : ['Wall']) m.screen(o); for (const s of of) m.channel(s.toLowerCase(), 'number', min, { min, max });
  return m.puckUI('menu', 'Menu', {}, d => { of.forEach((s, i) => d.add(`s${i}`, 'arc-slider', { Channel: s.toLowerCase() }, { name: s })); d.add('p', 'puck-page', { Otherwise: 'Page' }).wire('p.Puck UI > out.Puck UI'); }).add('menuui', 'puck:menu', {}, { puck: 1 }).wire('menuui.Puck UI > table.Puck UI');
};
const sheet = (m: Make, layers: string[]): Project => m.add('sheet', 'renderer-2d', { Transparent: false }).wire(`${layers.map(l => `${l}.Layer > sheet.Layers`).join('; ')}; sheet.Picture > wall.Picture`).project;
const line = (m: Make, id: string, from: string, y: number, size = 90): Make => m.add(id, 'text-2d', { Size: size, At: { x: 0, y } }).wire(`${from} > ${id}.Text`) as Make;

const NAMES = ['Red', 'Blue', 'Green'];
const ranking = (Order: string, sorted = true) => {
  const m = sliders('Ranking', NAMES).add('names', 'cons').add('values', 'cons');
  NAMES.forEach((s, i) => { m.add(`n${i}`, 'format-text', { Text: s }).add(`v${i}`, 'formula', { Formula: 'A', A: { channel: s.toLowerCase() } }).wire(`n${i}.Result > names.Input; v${i}.Result > values.Input`); });
  m.add('sort', 'sort', { Order }).add('row', 'format-text', { Text: '{A} > {B} > {C}' }).wire('names.List > sort.List');
  if (sorted) m.wire('values.List > sort.By');
  ['A', 'B', 'C'].forEach((pin, i) => { m.add(`g${i}`, 'get-slice', { Index: i, Kind: 'Text' }).wire(`sort.List > g${i}.List; g${i}.Value > row.${pin}`); });
  line(m, 'list', 'row.Result', 0);
  return sheet(m, ['list']);
};
const FOUR = ['North', 'East', 'South', 'West'], of4 = { A: { channel: 'north' }, B: { channel: 'east' }, C: { channel: 'south' }, D: { channel: 'west' } };
const average = (mean: string, top: string) => {
  const m = sliders('Marks', FOUR).add('mean', 'formula', { Formula: mean, ...of4 }).add('top', 'formula', { Formula: top, ...of4 }).add('a', 'format-number', { Decimals: 1 }).add('b', 'format-number', { Decimals: 1 }).wire('mean.Result > a.Value; top.Result > b.Value') as Make;
  line(m, 'one', 'a.Text', -150); line(m, 'two', 'b.Text', 150); return sheet(m, ['one', 'two']);
};
const ORANGE = rgb('ff8010');
const fade = (Time: number, start = BLUE, end = ORANGE) => {
  const arrows: ArrowSpec[] = [['night', 'day', 'day']];
  const m = new Make('Fade').table().strip('Lamp').channel('want', 'colour', start, { write: 'logic' }).puckUI('menu', 'Menu', {}, d => d.add('b', 'button', {}, { name: 'Day' }).add('p', 'puck-page', { Otherwise: 'Page' }).wire('b.Pressed > out.Day; p.Puck UI > out.Puck UI'));
  m.project.pucks.menu!.outputs.unshift({ name: 'Day', kind: 'event' });
  return m.add('menuui', 'puck:menu', {}, { puck: 1 }).logic('logic', 'Logic', machine({ night: ['Night', undefined, { sets: [{ channel: 'want', to: start }] }], day: ['Day', undefined, { sets: [{ channel: 'want', to: end }] }] }, arrows))
    .add('soft', 'damper', { Kind: 'Colour', Time, Input: { channel: 'want' } }).wire('menuui.Puck UI > table.Puck UI; menuui.Day > logic.day; soft.Output > lamp.Colour').project;
};
const WORDS = ['One', 'Two', 'Three', 'Four', 'Five'];
const five = (counts = true, last = true) => {
  const m = new Make('Five').table().screen('Wall').channel('last', 'text', '', { write: 'logic' }).puckUI('menu', 'Menu', {}, d => { WORDS.forEach((w, i) => d.add(`b${i}`, 'button', {}, { name: w }).wire(`b${i}.Pressed > out.${w}`)); d.add('p', 'puck-page', { Otherwise: 'Page' }).wire('p.Puck UI > out.Puck UI'); });
  m.project.pucks.menu!.outputs.unshift(...WORDS.map(name => ({ name, kind: 'event' as const })));
  const states = Object.fromEntries([['none', 'None'], ...WORDS.map(w => [w.toLowerCase(), [w, undefined, { sets: [{ channel: 'last', to: w }] }]])]);
  const arrows: ArrowSpec[] = Object.keys(states).flatMap(from => WORDS.filter(w => w.toLowerCase() !== from).map((w): ArrowSpec => [from, w.toLowerCase(), w.toLowerCase()]));
  m.add('menuui', 'puck:menu', {}, { puck: 1 }).logic('logic', 'Logic', machine(states, arrows)).add('count', 'counter', { Max: 1000 }).add('says', 'format-number').add('name', 'text-2d', { Size: 90, At: { x: 0, y: -150 }, Text: { channel: 'last' } }).wire('menuui.Puck UI > table.Puck UI');
  m.wire(WORDS.map(w => `menuui.${w} > logic.${w.toLowerCase()}`).join('; '));
  if (counts) m.wire(WORDS.map(w => `menuui.${w} > count.Up`).join('; '));
  m.wire('count.Value > says.Value'); line(m, 'number', 'says.Text', 150);
  return sheet(m, last ? ['name', 'number'] : ['number']);
};
const ring = (half: number, full = false) => {
  const m = sliders('Ring', ['Diameter'], 100, 900).add('r', 'formula', { Formula: `A * ${half}`, A: { channel: 'diameter' } }).add('red', full ? 'fill-paint' : 'stroke', { Colour: rgb('ff0000') }).add('ring', 'circle').add('says', 'format-number').add('white', 'fill-paint').add('number', 'text-2d', { Size: 30, At: { x: 0, y: 470 } })
    .wire('r.Result > ring.Radius; red.Paint > ring.Paint; menuui.Puck UI > table.Puck UI; white.Paint > number.Paint') as Make;
  m.project.root.wires = m.project.root.wires.filter((w, i, all) => all.findIndex(x => x.from.join() === w.from.join() && x.to.join() === w.to.join()) === i);
  m.add('value', 'formula', { Formula: 'A', A: { channel: 'diameter' } }).wire('value.Result > says.Value; says.Text > number.Text'); return sheet(m, ['ring', 'number']);
};
const again = (times: number, word = true) => {
  const m = sliders('Again', ['Count']).add('n', 'formula', { Formula: `A * ${times}`, A: { channel: 'count' } }).add('says', 'format-number').wire('n.Result > says.Value') as Make;
  line(m, 'number', 'says.Text', -150);
  if (!word) return sheet(m, ['number']);
  m.add('over', 'formula', { Formula: 'A > 20' }).add('which', 'choose', { Kind: 'Text', 'Input 1': 'low', 'Input 2': 'high' }).wire('n.Result > over.A; over.Result > which.Which'); line(m, 'word', 'which.Output', 150);
  return sheet(m, ['number', 'word']);
};
const N: Record<string, () => Proof> = {
  'n1-ranking': () => ({ right: { sort: made(ranking('Largest first')) }, wrong: [...nothing('n1-ranking'), { why: 'the smallest on top', made: made(ranking('Smallest first')), misses: ['order', 'changes'] }, { why: 'never sorted', made: made(ranking('Largest first', false)), misses: ['order', 'changes'] }] }),
  'n2-average': () => ({ right: { formula: made(average('(A + B + C + D) / 4', 'max(A, B, C, D)')) }, wrong: [...nothing('n2-average'), { why: 'the sum for the average', made: made(average('A + B + C + D', 'max(A, B, C, D)')), misses: ['average'] }, { why: 'the smallest for the highest', made: made(average('(A + B + C + D) / 4', 'min(A, B, C, D)')), misses: ['highest'] }] }),
  'n3-fade': () => ({ right: { damper: made(fade(1)) }, wrong: [...nothing('n3-fade'), { why: 'it jumps', made: made(fade(0)), misses: ['slowly'] }, { why: 'it turns red', made: made(fade(1, BLUE, rgb('ff0000'))), misses: ['orange', 'slowly'] }] }),
  'n4-last': () => ({ right: { states: made(five()) }, wrong: [...nothing('n4-last'), { why: 'nothing counts', made: made(five(false)), misses: ['count'] }, { why: 'the name is not on the wall', made: made(five(true, false)), misses: ['last'] }] }),
  'n5-ring': () => ({ right: { stroke: made(ring(0.5)) }, wrong: [...nothing('n5-ring'), { why: 'the diameter taken for the radius', made: made(ring(1)), misses: ['size', 'ring'] }, { why: 'a full disc', made: made(ring(0.5, true)), misses: ['ring'] }] }),
  'n6-again': () => ({ right: { formula: made(again(4)) }, wrong: [...nothing('n6-again'), { why: 'the second wish not done', made: made(again(3, false)), misses: ['four', 'word'] }, { why: 'no word', made: made(again(4, false)), misses: ['word'] }] }),
};
// The judge is the same in both languages, so it is proven once.
export const PROOFS: Record<string, () => Proof> = { ...N, ...Object.fromEntries(Object.entries(N).map(([k, f]) => [`${k}-fr`, f])) };
