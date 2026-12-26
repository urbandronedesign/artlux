// The widgets on every place of the table: what a finger must reach, what a hand must not touch, what an eye must read.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Colour, Value } from '@artlux/ix-contracts';
import { BAND_MM, doubts, FINGER_MM, isRing, SMALLEST, touches, turned } from '../src/arrange.ts';
import { arrange, thingsOf } from '../src/layout.ts';
import type { Thing, Where } from '../src/layout.ts';
import { cardAt, cardInner, dotsAt, INNER, more, SLICE_GAP, radial, slicesOf, spotsOf } from '../src/widgets/items.ts';
import type { MenuMore } from '../src/widgets/items.ts';
import { arcTrack, arcWords, inOpening, shownValue } from '../src/widgets/measure.ts';
import type { ArcMore, CardMore, StepsMore } from '../src/widgets/measure.ts';
import { apart, at, near0, nearest, sector, within } from '../src/widgets/round.ts';
import type { Cell } from '../src/widgets/round.ts';
import { light, skinOf } from '../src/widgets/skin.ts';
import { LINE, textWidth } from '../src/text.ts';
import { withNodes } from './help.ts';

const T = { w: 1660, h: 930 }, SHORT = ['Bread', 'Honey', 'Cheese', 'Apples', 'Wine', 'Olives', 'Salt', 'Herbs'], LONG = ['The first spring', 'A summer night', 'Harvest', 'October fog', 'First snow', 'The long winter', 'Ice breaks', 'Migration'];
const set = (items: string[], more: Record<string, Value> = {}) => ({ Items: items.join('\n'), ...more }), signs = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`Icon ${i + 1}`, 'Star']));
const one = (use: string, set: Record<string, Value>, where?: Where, name = 'Menu'): Thing => arrange(thingsOf(...page({ m: { use, name, set } })), where)[0]!;
function page(nodes: Parameters<typeof withNodes>[0]): Parameters<typeof thingsOf> { const p = withNodes(nodes); return [p, p.pucks.menu!.graph, 'Menu']; }
/** The middle, each edge, each corner; and between them. The puck itself is whole on the table. */
const PLACES: Where[] = [[830, 465], [830, 60], [830, 880], [45, 465], [1615, 465], [45, 45], [1615, 45], [45, 885], [1615, 885], [120, 100], [1500, 850], [830, 790], [150, 465]].map(([x, y]) => ({ ...T, at: { x: x!, y: y! }, angle: 0 }));
const on = (w: Where, x: number, y: number) => { const p = turned({ x, y }, w.angle); return Math.min(w.at.x + p.x, w.at.y + p.y, w.w - w.at.x - p.x, w.h - w.at.y - p.y); }, corners = (c: Cell) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: c.x + i! * c.w / 2, y: c.y + j! * c.h / 2 }));
const say = (w: Where, what: string) => `${what} at ${w.at.x}, ${w.at.y}`;
/** A circle of 18 mm lies whole in the slice: so a finger finds it. */
const finger = (s: Parameters<typeof within>[0]) => { for (let u = 0.2; u < 0.85; u += 0.05) if (within(s, at(s.inner + (s.outer - s.inner) * u, (s.from + s.to) / 2), FINGER_MM / 2 - 0.3)) return true; return false; };

test('a radial menu: 2 to 8 slices, on every place, none too small, none in the band of the hand', () => {
  for (const names of [SHORT, LONG]) for (let n = 2; n <= 8; n++) for (const w of PLACES) {
    const t = one('radial-menu', set(names.slice(0, n)), w), l = slicesOf(t), what = say(w, `${n} ${names[0]}`);
    assert.deepEqual(l.map(s => s.item), names.slice(0, n), what); assert.ok(!t.cut, `${what}: a name is cut`);
    for (const s of l) {
      assert.ok(s.inner >= BAND_MM, `${what}: under the hand`); assert.ok(finger(s), `${what}: too small for a finger: ${s.item}`);
      for (const r of [s.inner, s.outer]) for (let a = s.from; a <= s.to; a += 3) { const p = at(r, a); assert.ok(on(w, p.x, p.y) > -0.5, `${what}: off the table`); }
      // Its name lies in it, in letters that are read from where one stands, the same for all.
      assert.ok(s.label.size >= SMALLEST - 0.01 && Math.abs(s.label.size - l[0]!.label.size) < 0.01, what);
      const h = s.label.lines.length * LINE * s.label.size * 0.8 / 2, half = Math.max(...s.label.lines.map(x => textWidth(x, s.label.size))) / 2;
      for (const x of [-half, half]) for (const y of [-h, h]) assert.ok(within(s, { x: s.label.x + x, y: s.label.y + y }, 0.5), `${what}: "${s.item}" leaves its slice`);
    }
    for (const [i, a] of l.entries()) for (const b of l.slice(i + 1)) assert.ok(a.outer <= b.inner || b.outer <= a.inner || Math.abs(near0((a.from + a.to) / 2 - (b.from + b.to) / 2)) >= (a.to - a.from + b.to - b.from) / 2 - 0.01, `${what}: two slices lie on each other`);
  }
});
test('the letters are as large as the names allow; a word that never fits is broken and said', () => {
  assert.ok(one('radial-menu', set(['Forest', 'River', 'Mountains', 'Village', 'Harbour'])).cut === false); const five = slicesOf(one('radial-menu', set(['Forest', 'River', 'Mountains', 'Village', 'Harbour'])))[0]!.label.size; assert.ok(five >= 10, `${five}`);
  const t = one('radial-menu', set(['Yes', 'Donaudampfschifffahrt', 'No', 'Perhaps'])), l = slicesOf(t)[1]!.label; assert.equal(l.lines.join('').replace(/-/g, ''), 'Donaudampfschifffahrt'); assert.ok(doubts([t]).some(d => /cut/.test(d.text)));
  assert.ok(radial(['A', 'B'], 56, 90, { mid: 0, span: 360 })[0]!.label.size > 12);
});
test('round buttons: with signs and without, 2 to 8, on every place', () => {
  for (const icons of [true, false]) for (const names of [SHORT, LONG]) for (let n = 2; n <= 8; n++) for (const w of PLACES) {
    const t = one('button-ring', set(names.slice(0, n), icons ? signs(n) : {}), w), l = spotsOf(t), what = say(w, `${n} ${icons ? 'signs' : 'names'} ${names[0]}`);
    assert.equal(l.length, n);
    for (const c of l) { assert.ok(c.d >= FINGER_MM, what); assert.ok(nearest(c) >= BAND_MM - 0.5 || !icons && Math.hypot(c.cx, c.cy) - c.d / 2 >= BAND_MM - 0.5, `${what}: under the hand`); for (const p of corners(c)) assert.ok(on(w, p.x, p.y) > -0.5, `${what}: off the table`); }
    for (const [i, a] of l.entries()) for (const b of l.slice(i + 1)) assert.ok(icons ? apart(a, b, 0) : Math.hypot(a.cx - b.cx, a.cy - b.cy) >= (a.d + b.d) / 2, `${what}: ${a.item} and ${b.item} touch`);
  }
  assert.ok(doubts([one('button-ring', set(SHORT, signs(8)), { ...T, at: { x: 1605, y: 870 }, angle: 0 })]).some(d => /RadialMenu/.test(d.text)), 'far away: the designer says so');
});
test('cards: the front one whole and clear of its neighbours, wherever the front is; every one comes to the front', () => {
  for (const pictures of [true, false]) for (const w of PLACES) {
    const t = one('carousel', set(LONG, pictures ? { 'Picture 1': 'a.jpg' } : {}), w), m = more<MenuMore>(t), mid = t.arc!.mid, l = [-1, 0, 1].filter(d => d === 0 || m.sides![d < 0 ? 0 : 1]).map(d => cardAt(m.card!, cardInner(t), mid, d, m.sides!)), what = say(w, pictures ? 'pictures' : 'names');
    assert.ok(Math.min(m.card!.w, m.card!.h) >= FINGER_MM); for (const c of l) { assert.ok(nearest(c) >= BAND_MM, `${what}: under the hand`); for (const p of corners(c)) assert.ok(on(w, p.x, p.y) > -1, `${what}: off the table`); }
    for (const [i, a] of l.entries()) for (const b of l.slice(i + 1)) assert.ok(apart(a, b, 0), `${what}: cards touch`);
  }
});
test('arcs, notches, gauges: the way and its words on the table; the words of a slider not on its way', () => {
  for (const w of PLACES) for (const name of ['Hour', 'The height of the water']) {
    const what = say(w, name);
    for (const Middle of [90, -90, 0, 180]) {
      const t = one('arc-slider', { Channel: 'hour', Middle }, w, name), m = more<ArcMore>(t), r = arcTrack(t), { box } = arcWords(m, r);
      for (let a = m.from; a <= m.to; a += 4) { const p = at(r, a); assert.ok(on(w, p.x, p.y) > 0, `${what}: the way leaves the table`); } for (const p of corners(box)) assert.ok(on(w, p.x, p.y) > -1, `${what}: its words leave the table`);
      assert.ok(m.to - m.from >= 40 && r - 9 >= BAND_MM && nearest(box) >= r + 6, what);
    }
    for (const use of ['step-ring', 'gauge']) {
      const t = one(use, use === 'gauge' ? {} : { Channel: 'hour' }, w, 'Season'), b = { w: Math.max(26, textWidth(t.lines[0]!, t.letters) + 5.2), h: 27 }, c = { ...inOpening(b.w, b.h, more<StepsMore>(t).words, t.w / 2), ...b };
      assert.ok(nearest(c) >= 46.9, `${what}: ${use}, its name at the puck`); for (const p of corners(c)) assert.ok(on(w, p.x, p.y) > -1, `${what}: ${use}, its name leaves the table by ${-on(w, p.x, p.y)}`);
    }
    for (const Steps of [2, 5, 12]) {
      const t = one('step-ring', { Channel: 'hour', Steps }, w, 'Hour'), m = more<StepsMore>(t), r = t.w / 2; assert.ok(r - 9 >= BAND_MM);
      const notch = 2 * r * Math.sin((m.to - m.from) / (Steps - 1) / 2 * Math.PI / 180); assert.ok(notch >= Math.min(16, 280 / Steps) - 0.1 || Steps > 8, `${what}: ${Steps} notches, ${notch} mm`);
      for (let a = m.from; a <= m.to; a += 4) { const p = at(r, a); assert.ok(on(w, p.x, p.y) > 0, `${what}: notches off the table`); }
    }
  }
  // Two on one ring share it, one at each side.
  const [a, b] = arrange(thingsOf(...page({ a: { use: 'arc-slider', name: 'Hour', set: { Channel: 'hour' } }, b: { use: 'arc-slider', name: 'Wind', set: { Channel: 'hour', Middle: -90 } } }))) as [Thing, Thing]; assert.equal(arcTrack(a), arcTrack(b)); assert.ok(!touches(a, b));
});
test('a page with one of each: nothing touches, nothing is doubtful; two rings make room for each other at an edge', () => {
  const all = { a: { use: 'radial-menu', set: set(SHORT.slice(0, 5)) }, b: { use: 'arc-slider', name: 'Volume', set: { Channel: 'hour' } }, c: { use: 'toggle', name: 'Sound', set: { Channel: 'hour' } }, d: { use: 'badges', name: 'Found' }, e: { use: 'card', name: 'A title' }, f: { use: 'xy-pad', name: 'Wind', set: { Channel: 'hour' } } };
  const l = arrange(thingsOf(...page(all))); assert.deepEqual(doubts(l), []); assert.equal(l.length, 6);
  for (const w of PLACES.slice(0, 5)) { const r = arrange(thingsOf(...page({ a: { use: 'radial-menu', set: set(SHORT.slice(0, 4)) }, b: { use: 'step-ring', name: 'Level', set: { Channel: 'hour' } } })), w).filter(isRing); assert.ok(!touches(r[0]!, r[1]!), say(w, 'two rings')); }
});
const RGB = (s: string): Colour | null => { const m = s.match(/[\d.]+/g)?.map(Number); return m && m.length >= 3 && (m[3] ?? 1) > 0.7 ? { r: m[0]! / 255, g: m[1]! / 255, b: m[2]! / 255 } : null; };
test('every shape is seen on sand, on water, on a dark table: 3 to 1 by its surface or its edge', () => {
  const c = (r: number, g: number, b: number): Colour => ({ r: r / 255, g: g / 255, b: b / 255 }), grounds = { sand: c(251, 241, 216), 'dark sand': c(228, 205, 156), foam: c(200, 238, 240), water: c(31, 127, 148), dark: c(20, 36, 43) }, against = (a: Colour, b: Colour) => { const [x, y] = [light(a), light(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const colours = { amber: c(250, 194, 92), teal: c(92, 209, 199), white: c(255, 255, 255), rose: c(242, 120, 128), blue: c(40, 80, 200) };
  for (const style of ['Line', 'Solid', 'Glass', 'Soft']) for (const [n, colour] of Object.entries(colours)) for (const [g, ground] of Object.entries(grounds)) {
    const s = skinOf(colour, style), best = (...l: string[]) => Math.max(...l.map(RGB).filter(x => x !== null).map(x => against(x, ground)));
    assert.ok(best(s['--pick'], s['--pick-edge']) >= 3, `${style}, ${n} on ${g}: the chosen one ${best(s['--pick'], s['--pick-edge'])}`); assert.ok(best(s['--knob'], s['--pick-edge']) >= 3, `${style}, ${n} on ${g}: the knob`);
    if (style === 'Soft' || /sand|foam/.test(g)) assert.ok(best(s['--face'], s['--edge']) >= 3, `${style}, ${n} on ${g}: at rest ${best(s['--face'], s['--edge'])}`);
  }
});
test('a value is read as one speaks of it: hours as on a clock', () => {
  const day = { min: 0, max: 24, unit: 'h' }, read = (v: number, t: Parameters<typeof shownValue>[1]) => shownValue(v, t);
  assert.deepEqual([0, 9, 14.4, 14.34, 23.99, 24].map(v => read(v, day)), ['0:00', '9:00', '14:25', '14:20', '24:00', '24:00']);
  assert.equal(read(1.5, { min: 0, max: 2, unit: 'h' }), '1.50 h', 'a short time is no clock'); assert.equal(read(90, { min: 0, max: 360, unit: 'degrees' }), '90°'); assert.equal(read(3, { min: 1, max: 5 }), '3'); assert.equal(read(-0.001, { min: -1, max: 1 }), '0');
});
test('the dots of a carousel stay at its cards, also when something pushes them outward', () => {
  const alone = one('carousel', set(SHORT.slice(0, 4))), all = arrange(thingsOf(...page({ a: { use: 'step-ring', set: {} }, m: { use: 'carousel', set: set(SHORT.slice(0, 4)) } }))), t = all.find(t => t.node === 'm')!;
  assert.ok(Math.abs(dotsAt(alone) - INNER - 1.6) < 0.01); assert.ok(t.w > alone.w + 20, 'it is pushed'); assert.ok(Math.abs(cardInner(t) - dotsAt(t) - (cardInner(alone) - dotsAt(alone))) < 0.01); assert.ok(dotsAt(t) > dotsAt(alone) + 10);
});
test('between two slices one sees the table: at least 2 mm, all along their sides', () => {
  const s = { inner: 60, outer: 100, from: -45, to: 45 }, path = sector(s, SLICE_GAP, 0.2), points = [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)(?=[A-Z]|$)/g)].map(m => ({ x: +m[1]!, y: +m[2]! })); assert.ok(points.length >= 4, path);
  // How far each corner is from the line between it and its neighbour.
  for (const p of points) for (const a of [-45, 45]) { const e = at(1, a); if (p.x * e.x + p.y * e.y > 0 && Math.sign(p.x) === Math.sign(e.x)) assert.ok(Math.abs(p.x * e.y - p.y * e.x) >= 1, `${JSON.stringify(p)} in ${path}`); }
});
test('a name beside a value is read by somebody who stands: 12, smaller only when it is long; a card is centred on a wish', () => {
  const ch = { Channel: 'hour' }, size = (t: Thing) => t.use.includes('arc-slider') ? more<ArcMore>(t).name.size : t.letters;
  for (const name of ['Hour', 'Wind', 'Volume']) for (const [use, set] of [['arc-slider', ch], ['step-ring', ch], ['gauge', {}], ['gauge', { Look: 'Round' }], ['countdown', {}], ['xy-pad', ch], ['badges', {}]] as const) assert.ok(size(one(use, set, undefined, name)) >= (set !== ch && 'Look' in set ? 9 : 12), `${use}: ${name} ${size(one(use, set, undefined, name))}`);
  const long = one('step-ring', ch, undefined, 'The height'); assert.ok(size(long) < 12 && !long.cut); assert.ok(one('step-ring', ch, undefined, 'The height of the water').cut, 'and the designer says when it is cut');
  assert.equal(more<CardMore>(one('card', {})).centre, false, 'a project made before opens as it was'); assert.equal(more<CardMore>(one('card', { Align: 'Centre' })).centre, true);
});

test('the words of a widget come from its input, and without one from the name of its node, as before', () => {
  const live = (node: Parameters<typeof withNodes>[0][string], now: Record<string, Value> | undefined) => { const [p, g, name] = page({ m: node }); return thingsOf(p, g, name, () => now); };
  const card = (Title: Value | undefined, name = 'The hill') => { const now = Title === undefined ? undefined : { Title, Text: 'One hour to walk up.', Show: true }; return arrange(live({ use: 'card', name, set: {} }, now))[0]!; }, head = (t: Thing) => more<CardMore>(t).title;
  assert.equal(head(card(undefined)).lines.join(' '), 'The hill'); for (const empty of ['', '   ']) assert.deepEqual(head(card(empty)), head(card(undefined)), 'an empty wire is no title');
  assert.equal(head(card('La colline')).lines.join(' '), 'La colline');
  // Longer than two lines of large letters: smaller first, and only then cut.
  const long = head(card('A walk up the old hill behind the mill and back along the river')); assert.ok(long.size < head(card('The hill')).size && long.size >= SMALLEST - 0.01, `${long.size}`); assert.ok(long.lines.length <= 3 && !long.cut, long.lines.join(' / '));
  assert.ok(head(card('word '.repeat(80))).cut && head(card('word '.repeat(80))).lines.length === 3); assert.equal(head(card(undefined, 'word '.repeat(80))).lines.length, 2, 'a name stays as it was');
  for (const t of [card('A walk up the old hill behind the mill and back along the river'), card('Donaudampfschifffahrtsgesellschaftskapitän')]) for (const l of head(t).lines) assert.ok(textWidth(l, head(t).size) <= t.w, l);
  for (const use of ['arc-slider', 'step-ring', 'toggle', 'xy-pad', 'gauge', 'countdown', 'badges']) {
    const of = (Text?: string) => live({ use, name: 'Volume', set: {} }, { Show: true, ...(Text !== undefined && { Text }) })[0]!.text; assert.deepEqual([of(), of(''), of('Lautstärke')], ['Volume', 'Volume', 'Lautstärke'], use);
  }
});
