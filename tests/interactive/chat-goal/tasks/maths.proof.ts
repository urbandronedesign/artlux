import type { Project } from '@artlux/ix-contracts';
import { but, cut, Make } from '../kit/make.ts';
import type { Proof } from '../kit/types.ts';
import { nothing as none } from './a.proof.ts';
import { broken, MATHS, TASKS as BOTH } from './maths.ts';

export const TASKS = BOTH;
const nothing = (id: string) => none(id, MATHS), made = (project: Project) => ({ project });
/** Sliders from 0 to 10 on one page beside puck 1, each with a channel of its name in small letters. */
const sliders = (name: string, ...of: string[]): Make => {
  const m = new Make(name).table().screen('Wall'); for (const s of of) m.channel(s.toLowerCase(), 'number', 0, { min: 0, max: 10 });
  return m.puckUI('menu', 'Menu', {}, d => { of.forEach((s, i) => d.add(`s${i}`, 'arc-slider', { Channel: s.toLowerCase() }, { name: s })); d.add('p', 'puck-page', { Otherwise: 'Page' }).wire('p.Puck UI > out.Puck UI'); }).add('menuui', 'puck:menu', {}, { puck: 1 }).wire('menuui.Puck UI > table.Puck UI');
};
/** The text of `from`, large on Wall. */
const onWall = (m: Make, from: string): Project => m.add('white', 'fill-paint').add('number', 'text-2d', { Size: 200 }).add('sheet', 'renderer-2d', { Transparent: false }).wire(`${from} > number.Text; white.Paint > number.Paint; number.Layer > sheet.Layers; sheet.Picture > wall.Picture`).project;
const A = { A: { channel: 'adults' }, B: { channel: 'children' } };
const price = (Formula: string) => onWall(sliders('Price', 'Adults', 'Children').add('sum', 'formula', { Formula, ...A }).add('says', 'format-number', { Decimals: 1 }).wire('sum.Result > says.Value'), 'says.Text');
const steps = () => onWall(sliders('Price', 'Adults', 'Children').add('old', 'multiply', { A: { channel: 'adults' }, B: 12 }).add('young', 'multiply', { A: { channel: 'children' }, B: 5 }).add('all', 'add').add('less', 'multiply', { B: 0.9 }).add('much', 'threshold', { Limit: 50 }).add('which', 'choose', { Kind: 'Number' }).add('says', 'format-number', { Decimals: 1 })
  .wire('old.Result > all.A; young.Result > all.B; all.Result > less.A; all.Result > much.Value; much.Above > which.Which; all.Result > which.Input 1; less.Result > which.Input 2; which.Output > says.Value'), 'says.Text');
const minutes = (whole: string, rest: string, Digits = 2) => onWall(new Make('Time').table().screen('Wall').add('puck', 'puck', { Which: '1' }).add('m', 'formula', { Formula: whole }).add('s', 'formula', { Formula: rest }).add('two', 'format-number', { Digits }).add('both', 'format-text', { Text: '{A}:{B}' })
  .wire('puck.Turns > m.A; puck.Turns > s.A; s.Result > two.Value; m.Result > both.A; two.Text > both.B'), 'both.Result');
const parts = () => onWall(new Make('Time').table().screen('Wall').add('puck', 'puck', { Which: '1' }).add('all', 'multiply', { B: 300 }).add('even', 'round').add('m', 'divide', { B: 60 }).add('down', 'round', { Mode: 'Down' }).add('s', 'modulo', { B: 60 }).add('two', 'format-number', { Digits: 2 }).add('both', 'format-text', { Text: '{A}:{B}' })
  .wire('puck.Turns > all.A; all.Result > even.Input; even.Output > m.A; even.Output > s.A; m.Result > down.Input; s.Result > two.Value; down.Output > both.A; two.Text > both.B'), 'both.Result');
const double = (B: number) => onWall(sliders('Double', 'Size').add('twice', 'multiply', { A: { channel: 'size' }, B }).add('says', 'format-number', { Decimals: 1 }).wire('twice.Result > says.Value'), 'says.Text');
const line = () => onWall(sliders('Double', 'Size').add('twice', 'formula', { Formula: 'A * 2', A: { channel: 'size' } }).add('says', 'format-number', { Decimals: 1 }).wire('twice.Result > says.Value'), 'says.Text');
const M: Record<string, () => Proof> = {
  'm1-price': () => ({ right: { formula: made(price('if(A * 12 + B * 5 > 50, (A * 12 + B * 5) * 0.9, A * 12 + B * 5)')), nodes: made(steps()) }, wrong: [...nothing('m1-price'), { why: 'always a tenth less', made: made(price('(A * 12 + B * 5) * 0.9')), misses: ['price', 'less', 'fifty'] }, { why: 'never less', made: made(price('A * 12 + B * 5')), misses: ['less'] },
    { why: 'less at 50 too', made: made(price('if(A * 12 + B * 5 >= 50, (A * 12 + B * 5) * 0.9, A * 12 + B * 5)')), misses: ['fifty'] }, { why: 'the sliders do nothing', made: made(but(price('A * 12 + B * 5'), p => { p.root.nodes.sum!.in = {}; })), misses: ['price', 'less', 'fifty'] }] }),
  'm2-minutes': () => ({ right: { formula: made(minutes('floor(round(A * 300) / 60)', 'round(A * 300) % 60')), nodes: made(parts()) }, wrong: [...nothing('m2-minutes'), { why: 'the seconds go beyond 60', made: made(minutes('floor(A * 5)', 'round(A * 300)')), misses: 'all' }, { why: 'ten minutes for a turn', made: made(minutes('floor(A * 10)', 'round(A * 600) % 60')), misses: 'all' }, { why: '1:5 and not 1:05', made: made(minutes('floor(round(A * 300) / 60)', 'round(A * 300) % 60', 1)), misses: ['zeros'] }] }),
  'm3-double': () => ({ right: { node: made(double(2)), formula: made(line()) }, wrong: [...nothing('m3-double'), { why: 'three times', made: made(double(3)), misses: ['double'] }, { why: 'the number is not on the wall', made: made(cut(double(2), 'sheet', 'wall')), misses: ['double'] }] }),
  'm4-repair': () => ({ right: { formula: made(broken('A * B')), node: made(but(broken(), p => { const { set: _, ...n } = p.root.nodes.area!; p.root.nodes.area = { ...n, use: 'artlux/multiply@1' }; })) }, wrong: [...nothing('m4-repair').slice(1), { why: 'an empty project', made: made(new Make('New').project), misses: 'all' }, { why: 'another formula that can be read', made: made(broken('A + B')), misses: 'all' }, { why: 'a number is written there', made: made(but(broken('A * B'), p => { p.root.wires = p.root.wires.filter(w => w.to[0] !== 'number' || w.to[1] !== 'Text'); p.root.nodes.number!.in = { ...p.root.nodes.number!.in, Text: { value: '24' } }; })), misses: ['follows'] }] }),
};
// The judge is the same in both languages, so it is proven once.
export const PROOFS: Record<string, () => Proof> = { ...M, ...Object.fromEntries(Object.entries(M).map(([k, f]) => [`${k}-fr`, f])) };
