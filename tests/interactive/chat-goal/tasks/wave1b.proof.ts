import type { Project } from '@artlux/ix-contracts';
import { BLACK, Make, rgb } from '../kit/make.ts';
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

const N: Record<string, () => Proof> = {
  'n7-chart': () => ({ right: { table: made(chart()) }, wrong: [...nothing('n7-chart'), { why: 'the numbers were copied', made: made(chart(undefined, { fixed: true })), misses: ['file'] }, { why: 'all bars as long', made: made(chart('900')), misses: ['lengths', 'file'] }, { why: 'the largest first', made: made(chart(undefined, { sort: '-Diameter' })), misses: ['lengths', 'file'] }] }),
};
// The judge is the same in both languages, so it is proven once.
export const PROOFS: Record<string, () => Proof> = { ...N, ...Object.fromEntries(Object.entries(N).map(([k, f]) => [`${k}-fr`, f])) };
