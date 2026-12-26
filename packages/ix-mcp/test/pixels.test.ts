// Paths out of pixels, and what differs between two pictures: on small drawings that are made here.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { svg } from '@artlux/ix-contracts/path';
import { compare, palette, rgbOf, wordOf } from '../src/pixels.ts';
import type { Pixels, Rgb } from '../src/pixels.ts';
import { better, svgText, trace } from '../src/trace.ts';

type Ink = (x: number, y: number) => string | null;
/** The last one that has a colour there wins. Four looks into each pixel, so edges are soft as in a real picture. */
function draw(w: number, h: number, ...inks: Ink[]): Pixels {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = [0, 0, 0]; for (const [a, b] of [[.25, .25], [.75, .25], [.25, .75], [.75, .75]] as const) { let c = '#ffffff'; for (const i of inks) c = i(x + a, y + b) ?? c; rgbOf(c)!.forEach((v, i) => { s[i]! += v / 4; }); } data.set([...s, 255], (y * w + x) * 4); }
  return { width: w, height: h, data };
}
const disc = (cx: number, cy: number, r: number, c: string): Ink => (x, y) => (Math.hypot(x - cx, y - cy) < r ? c : null), rect = (x0: number, y0: number, x1: number, y1: number, c: string): Ink => (x, y) => (x > x0 && x < x1 && y > y0 && y < y1 ? c : null);
const O = { near: 0.1, unit: 1, x: 0, y: 0, slack: 0.7, most: 4000 };
/** All points on the way, from its curves. */
const points = (d: string): [number, number][] => { const r = svg(d); assert.equal(r.wrong, undefined); return r.outline.flatMap(l => { let x = l.x, y = l.y; const out: [number, number][] = [[x, y]]; for (let i = 0; i < l.to.length; i += 6) { const t = l.to.slice(i, i + 6), s = Number.isNaN(t[0]); for (let k = 1; k <= 8; k++) { const u = k / 8, v = 1 - u; out.push(s ? [x + (t[4]! - x) * u, y + (t[5]! - y) * u] : [v ** 3 * x + 3 * v * v * u * t[0]! + 3 * v * u * u * t[2]! + u ** 3 * t[4]!, v ** 3 * y + 3 * v * v * u * t[1]! + 3 * v * u * u * t[3]! + u ** 3 * t[5]!]); } x = t[4]!; y = t[5]!; } return out; }); };

test('a ring: its hole stays open, it lies on the true circles, and it is short', () => {
  const t = trace(draw(300, 200, disc(150, 100, 70, '#cc3322'), disc(150, 100, 30, '#ffffff')), O); assert.equal(t.list.length, 1);
  const [r] = t.list; assert.deepEqual([r!.pieces, r!.holes, r!.specks], [1, 1, 0]); assert.ok(r!.d.length < 180, r!.d); assert.ok(Math.abs(r!.x - 150) < 1 && Math.abs(r!.width - 140) < 2);
  for (const [x, y] of points(r!.d)) { const q = Math.hypot(x, y); assert.ok(Math.min(Math.abs(q - 70), Math.abs(q - 30)) < 1.6, `${q}`); }
  // Round the other way: so a rule that counts turns leaves it open as well.
  const turn = r!.d.split(/(?=M)/).map(d => { const l = points(d); return Math.sign(l.reduce((s, [x, y], i) => { const [a, b] = l[(i + 1) % l.length]!; return s + x * b - a * y; }, 0)); }); assert.deepEqual([...turn].sort(), [-1, 1]);
});
test('a box keeps its corners and is a few straight lines', () => {
  const [b] = trace(draw(200, 200, rect(40, 60, 160, 140, '#224488')), { ...O, unit: 5, x: -500, y: -500 }).list;
  assert.ok(b!.d.length < 90, b!.d); assert.ok(Math.abs(b!.x) < 5 && Math.abs(b!.y) < 5 && Math.abs(b!.width - 600) < 12, JSON.stringify(b)); assert.equal(better(b!), null);
  for (const [cx, cy] of [[-300, -200], [300, -200], [300, 200], [-300, 200]]) assert.ok(Math.min(...points(b!.d).map(([x, y]) => Math.hypot(x - cx!, y - cy!))) < 14, `${cx} ${cy} ${b!.d}`);
});
test('one colour of several, specks left out, a limit for the letters, and a word when drawing anew is better', () => {
  const p = draw(300, 200, rect(0, 120, 300, 200, '#3a7d44'), disc(80, 60, 30, '#e8b020'), rect(200, 20, 202, 90, '#222222'), disc(250, 50, 1.2, '#e8b020'));
  const all = trace(p, O); assert.deepEqual(all.list.map(l => wordOf(l.colour)).sort(), ['dark grey', 'green', 'yellow'], JSON.stringify(all.list.map(l => [wordOf(l.colour), l.colour])));
  const [sun] = trace(p, { ...O, colour: [232, 176, 32] }).list; assert.equal(sun!.pieces, 1); assert.ok(Math.abs(sun!.x - 80) < 1);
  assert.match(better(trace(p, { ...O, colour: [34, 34, 34] }).list[0]!)!, /pixels/);
  const wild = draw(300, 300, (x, y) => (Math.hypot(x - 150, y - 150) < 90 + 25 * Math.sin(Math.atan2(y - 150, x - 150) * 23) ? '#000000' : null)), long = trace(wild, O), short = trace(wild, { ...O, most: 500 }); assert.ok(long.letters > 700); assert.ok(short.letters <= 500 && short.slack > 0.7);
  assert.match(svgText(all, 0, 0, 300, 200), /^<svg .*viewBox="0 0 300 200">.*fill="#/);
});
test('nothing there, all of one colour, and a shape at the edge', () => {
  assert.equal(trace(draw(50, 50), O).list.length, 0); assert.equal(trace(draw(50, 50), { ...O, colour: [0, 0, 0] }).list.length, 0);
  const [e] = trace(draw(100, 100, rect(-5, 30, 50, 70, '#000000')), O).list; assert.ok(Math.abs(e!.width - 50) < 1.5, `${e!.width}`);
});

const scene = (bx: number, roof: string): Pixels => draw(320, 180, () => '#bfe3f5', rect(0, 130, 320, 180, '#2f6fa8'), rect(200, 80, 250, 130, '#d9c39a'), rect(200, 60, 250, 80, roof), disc(bx, 120, 14, '#7a4a21'));
test('two faults are found: a shape that stands elsewhere, and another colour', () => {
  const c = compare(scene(60, '#c0392b'), scene(130, '#2e8b57')); assert.equal(c.more, 0); assert.equal(c.list.length, 2, JSON.stringify(c.list));
  const roof = c.list.find(d => !d.moved)!, boat = c.list.find(d => d.moved)!;
  assert.ok(Math.abs(roof.x * 320 - 225) < 2 && Math.abs(roof.y * 180 - 70) < 2); assert.equal(wordOf(roof.sketch), 'red'); assert.match(wordOf(roof.piece), /green/);
  assert.ok(Math.abs((boat.moved!.to.x - boat.moved!.from.x) * 320 - 70) < 2, JSON.stringify(boat));
});
test('the same picture has no differences, also one pixel further and a little darker', () => {
  assert.equal(compare(scene(60, '#c0392b'), scene(60, '#c0392b')).share, 0); assert.ok(compare(scene(60, '#c0392b'), scene(61, '#b83528')).share < 0.002);
});
test('what the sketch does not cover is no difference', () => {
  const mask = new Uint8Array(320 * 180).fill(1); for (let y = 0; y < 180; y++) mask.fill(0, y * 320 + 190, (y + 1) * 320); const c = compare(scene(60, '#c0392b'), scene(60, '#2e8b57'), mask); assert.equal(c.share, 0);
});
test('colours have names, and shades are one', () => {
  for (const [c, w] of [['#fff', 'white'], ['#000', 'black'], ['#808080', 'grey'], ['#e01010', 'red'], ['#1a8f2c', 'green'], ['#1040d0', 'blue'], ['#ffe020', 'yellow'], ['#6b4423', 'brown'], ['#ff8c00', 'orange'], ['#7a1fa2', 'violet']] as const) assert.match(wordOf(rgbOf(c)!), new RegExp(w), `${c} ${wordOf(rgbOf(c) as Rgb)}`);
  assert.equal(palette([draw(40, 40, (x, y) => (y < 20 ? (x < 20 ? '#204080' : '#224284') : null))]).length, 2);
});
