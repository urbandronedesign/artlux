// The widgets on every place of the table: what a finger must reach, what a hand must not touch, what an eye must read.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Colour, Value } from '@artlux/ix-contracts';
import { BAND_MM, doubts, extent, FINGER_MM, isRing, PUCK_MM, SMALLEST, touches, turned } from '../src/arrange.ts';
import { arrange, thingsOf } from '../src/layout.ts';
import type { Thing, Where } from '../src/layout.ts';
import { cardAt, cardInner, caught, dotsAt, INNER, more, SLICE_GAP, radial, shiftOf, slicesOf, spotsOf, badgeAt } from '../src/widgets/items.ts';
import type { MenuMore } from '../src/widgets/items.ts';
import { arcTrack, arcWords, inOpening, shownValue, timeWords } from '../src/widgets/measure.ts';
import type { ArcMore, CardMore, StepsMore, TimeMore } from '../src/widgets/measure.ts';
import { apart, at, near0, nearest, sector, within } from '../src/widgets/round.ts';
import type { Cell } from '../src/widgets/round.ts';
import { light, skinOf } from '../src/widgets/skin.ts';
import { createGlide } from '../src/glide.ts';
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

test('a time line: its way, its plate and the words of its marks stay on the table and apart, on every place; also beside another ring', () => {
  const YEARS = '0 Empty rocks\n12 One year\n24 Two years\n60 Five years', MONTHS = Array.from({ length: 13 }, (_, i) => `${i * 5} ${['The first spring', 'June', 'October'][i % 3]!}`).join('\n');
  for (const Marks of [YEARS, MONTHS, '']) for (const beside of [false, true]) for (const w of [undefined, ...PLACES]) {
    const l = arrange(thingsOf(...page({ ...(beside && { a: { use: 'button-ring', set: set(SHORT.slice(0, 3)) } }), m: { use: 'time-ring', name: 'Years', set: { Min: 0, Max: 60 }, in: { Marks: { value: Marks } } } })), w), t = l.find(t => t.node === 'm')!, m = more<TimeMore>(t), r = arcTrack(t), { plate, labels } = timeWords(m, r), what = `${w ? say(w, 'marks') : 'nowhere'} ${m.marks.length} ${beside}`, boxes = [plate, ...labels.map(x => x.box)];
    assert.ok(r - 9 >= BAND_MM && nearest(plate) >= 46, what); boxes.forEach((a, i) => { for (const b of boxes.slice(i + 1)) assert.ok(apart(a, b, 1), `${what}: words on each other`); }); for (const c of boxes) for (const p of corners(c)) assert.ok(Math.hypot(p.x, p.y) <= t.w / 2 + t.band! + 0.5, `${what}: further out than it says`);
    if (beside) assert.ok(!touches(l[0]!, l[1]!), `${what}: on the other ring`); if (!w || beside) continue;
    for (let a = m.from; a <= m.to; a += 4) { const p = at(r, a); assert.ok(on(w, p.x, p.y) > 0, `${what}: the way leaves the table`); } for (const c of boxes) for (const p of corners(c)) assert.ok(on(w, p.x, p.y) > -1, `${what}: words leave the table by ${-on(w, p.x, p.y)}`);
    if (Marks === YEARS && w.at.x > 200 && w.at.x < 1400 && w.at.y > 200 && w.at.y < 700) assert.equal(labels.length, 4, what);
  }
});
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
const TOPICS = ['Fish', 'Plants', 'Wind', 'Boats', 'People'], ring = (more: Record<string, Value> = {}, where?: Where, n = 5) => one('button-ring', set(TOPICS.slice(0, n), { ...signs(n), ...more }), where);
test('the author says how large the buttons are, how far out, where they begin and how much of the circle they take', () => {
  for (const mm of [20, 40, 60]) assert.ok(spotsOf(ring({ 'Button Size': mm })).every(s => s.d === mm)); assert.ok(spotsOf(ring()).every(s => s.d >= 20), 'a finger, without any setting');
  const a = (s: { cx: number; cy: number }) => near0(Math.atan2(s.cx, -s.cy) * 180 / Math.PI); assert.ok(Math.abs(a(spotsOf(ring())[0]!)) < 1); assert.ok(Math.abs(a(spotsOf(ring({ Angle: 90 }))[0]!) - 90) < 1);
  const half = spotsOf(ring({ Span: 180 })).map(a); assert.ok(Math.abs(half[0]! + half.at(-1)!) < 1 && Math.abs(half[2]!) < 1 && half.every(x => Math.abs(x) <= 90.5), half.join());
  const d = (t: Thing) => Math.min(...spotsOf(t).map(s => nearest(s))); assert.ok(Math.abs(d(ring({ Distance: 90 })) - 90) < 1.5, `${d(ring({ Distance: 90 }))}`);
});
test('buttons that go round with the puck: one radius, never on each other, never under the hand; at an edge they stand still on the table', () => {
  for (const at of ['Under', 'Inside', 'Nowhere']) for (const n of [2, 5, 8]) {
    const t = one('button-ring', set(SHORT.slice(0, n), { ...signs(n), 'Turn With Puck': true, 'Words At': at })), l = spotsOf(t); assert.equal(t.turns, true); let was: number | null = null;
    for (let q = 0; q < 360; q += 7) { const now = l.map((s, i) => { const m = shiftOf(t, i, q); return { ...s, x: s.x + m.x, y: s.y + m.y, cx: s.cx + m.x, cy: s.cy + m.y }; });
      for (const [i, a] of now.entries()) { const r = Math.hypot(a.cx, a.cy); was ??= r; assert.ok(Math.abs(r - was) < 0.01, 'the ring breathes'); assert.ok(nearest(a) >= BAND_MM - 0.5, `${at} ${n} at ${q}: under the hand`); assert.ok(farthestOf(a) <= t.w / 2 + t.band! + 0.5, 'outside of its own ring'); for (const b of now.slice(i + 1)) assert.ok(apart(a, b, 0), `${at} ${n} at ${q}`); } }
  }
  for (const w of PLACES.slice(3, 9)) { const t = ring({ 'Turn With Puck': true }, w); assert.equal(t.turns, undefined); for (const c of spotsOf(t)) for (const p of corners(c)) assert.ok(on(w, p.x, p.y) > -0.5, say(w, 'off the table')); }
});
test('two short words in a button stand on one line, with letters that are still read; long ones take two', () => {
  const l = (words: string, d = 46) => spotsOf(one('button-ring', set(['Fish', 'Wind'], { ...signs(2), 'Button Size': d, 'Words At': 'Inside' }))).length && spotsOf(one('button-ring', set(['Fish', words], { ...signs(2), 'Button Size': d, 'Words At': 'Inside' })));
  const short = l('Une place') as ReturnType<typeof spotsOf>; assert.deepEqual(short.map(s => s.label.lines.length), [1, 1]); assert.ok(short.every(s => s.label.size >= 6 && s.label.size === short[0]!.label.size), `${short[0]!.label.size}`);
  for (const s of short) assert.ok(textWidth(s.label.lines[0]!, s.label.size) < s.d);
  const long = l('A very long walk') as ReturnType<typeof spotsOf>; assert.equal(long[1]!.label.lines.length, 2); assert.ok(long[1]!.label.size >= SMALLEST - 0.01);
});
const farthestOf = (c: Cell) => Math.max(...corners(c).map(p => Math.hypot(p.x, p.y)));
test('other words for the same items, by a wire: the picture of the ring grows, the items stay', () => {
  const g = page({ m: { use: 'button-ring', name: 'M', set: set(TOPICS, signs(5)) } }), t = arrange(thingsOf(g[0], g[1], g[2], () => ({ Words: 'Poissons\nPlantes\n\nBateaux' })))[0]!, l = spotsOf(t); assert.deepEqual(l.map(s => s.item), TOPICS); assert.deepEqual(l.map(s => s.label.lines.join(' ')), ['Poissons', 'Plantes', 'Wind', 'Bateaux', 'People']);
});
test('a card keeps to its side, and goes to another one at an edge or beside the other puck', () => {
  const card = (Side: string, where?: Where, more = {}) => one('card', { Side, ...more }, where, 'The great migration'), T0 = { ...T, at: { x: 830, y: 465 }, angle: 0 };
  assert.ok(card('Right', T0).x > 0 && card('Left', T0).x < 0 && card('Above', T0).y < 0 && card('Below', T0).y > 0); assert.ok(card('Right', { ...T0, at: { x: 1610, y: 465 } }).x < 0); assert.ok(card('Below', { ...T0, at: { x: 830, y: 885 } }).y < 50);
  assert.ok(card('Right', { ...T0, wall: { n: { x: 1, y: 0 }, d: 100 } }).x < 0, 'the other puck'); assert.ok(Math.abs(card('Right', T0, { Distance: 120 }).x - card('Right', T0, { Distance: 120 }).w / 2 - 120) < 3);
  for (const side of ['Automatic', 'Right', 'Left', 'Above', 'Below']) for (const w of PLACES) { const t = card(side, w); for (const p of corners(t)) assert.ok(on(w, p.x, p.y) > -0.5, `${side} ${say(w, 'off the table')}`); assert.ok(nearest(t) >= PUCK_MM, `${side} ${say(w, 'under the puck')}`); }
  // Around the ring of the same page.
  const [r, c] = arrange(thingsOf(...page({ r: { use: 'button-ring', name: 'R', set: set(TOPICS, signs(5)) }, c: { use: 'card', name: 'C', set: { Side: 'Right' } } }))); assert.ok(!touches(r!, c!, 0));
});
test('letters of a card in mm; the size of a page is what is there', () => {
  const m = (more = {}) => { const t = one('card', { 'Title Letters': 10, ...more }); return more_(t).title.size * 0.698; }; assert.ok(Math.abs(m() - 10) < 0.05); assert.ok(Math.abs(m({ 'Title Letters': 6 }) - 6) < 0.05);
  const e = extent([one('card', { Side: 'Right', Size: 200 })]); assert.ok(e.w > 240 && e.w < 310 && e.h < 100, JSON.stringify(e)); const r = ring(), f = extent([r]); assert.ok(Math.abs(f.w - r.w - 2 * r.band!) < 1 && Math.abs(f.h - f.w) < 1); const h = extent([ring({ Span: 90 }, undefined, 2)]); assert.ok(h.h < f.h && h.w < f.w);
});
const more_ = (t: Thing) => more<CardMore>(t);
test('a ring that turns and one that stands still go out and come in, each in its own form', () => {
  const a = ring({ 'Turn With Puck': true }), b = ring(), c = ring({ 'Turn With Puck': true }, PLACES[7]);
  for (const [from, to] of [[a, b], [b, a], [a, c], [c, a]] as const) { const g = createGlide(); g.step('p', [from], 16, false); g.step('p', [to], 16, false); for (const t of g.look('p', [to])) if (t.turns) for (let i = 0; i < 5; i++) { const m = shiftOf(t, i, 33); assert.ok(Number.isFinite(m.x + m.y)); } }
});

const inputs = (use: string, set: Record<string, Value>, values: Record<string, Value>, where?: Where): Thing => { const [p, g, on] = page({ m: { use, name: 'Menu', set, in: Object.fromEntries(Object.entries(values).map(([k, value]) => [k, { value }])) } }); return arrange(thingsOf(p, g, on), where)[0]!; };
test('empty, the new inputs of a menu change nothing of how it lies', () => {
  for (const [use, names] of [['button-ring', ['Possible', 'Things', 'Icons']], ['radial-menu', ['Possible']], ['carousel', ['Things', 'Pictures', 'Choose']]] as const) for (const w of [undefined, ...PLACES]) assert.equal(JSON.stringify(inputs(use, set(SHORT, { 'Icon 1': 'Star' }), Object.fromEntries(names.map(k => [k, ''])), w)), JSON.stringify(one(use, set(SHORT, { 'Icon 1': 'Star' }), w)), use);
});
test('a Carousel with many things: as many as the Span holds, none in two places, apart, on the table; nothing in an empty one', () => {
  for (const n of [1, 2, 3, 4, 5, 6, 24, 60]) for (const Look of ['Cards', 'Round']) for (const Span of [0, 150, 330]) for (const w of [undefined, ...PLACES]) {
    const t = inputs('carousel', { Look, Span, Angle: 40 }, { Things: Array.from({ length: n }, (_, i) => `Thing ${i + 1}`).join('\n') }, w), m = more<MenuMore>(t), mid = t.arc!.mid, what = `${n} ${Look} ${Span}${w ? ` ${say(w, '')}` : ''}`, turn = n < 3 ? Infinity : n / 2;
    assert.ok(m.sides![0] + m.sides![1] + 1 <= Math.max(n, 3), what);
    // Half a card on: the one that leaves and the one that comes are the same thing, and nobody sees either.
    if (n > 2 && Number.isInteger(turn)) assert.ok(cardAt(m.card!, cardInner(t), mid, turn, m.sides!, turn).opacity < 1e-6, what);
    const l = Array.from({ length: m.sides![0] + m.sides![1] + 1 }, (_, i) => cardAt(m.card!, cardInner(t), mid, i - m.sides![0], m.sides!, turn)); for (const c of l) assert.ok(c.opacity > 0.98, what);
    if (Look === 'Round') l.forEach((a, i) => l.slice(i + 1).forEach(b => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= (a.w + b.w) / 2 + 0.5, `${what}: two discs touch`)));
    if (w && n > 4 && Look === 'Round') for (const c of l) assert.ok(on(w, c.x, c.y) > c.w / 2 - 6, `${what}: off the table by ${on(w, c.x, c.y) - c.w / 2}`);
  }
  assert.equal(more<MenuMore>(inputs('carousel', {}, { Things: '\n' })).items.length, 3, 'an empty text asks for nothing: the Items');
});
test('the card that looks like the front one is the chosen one, wherever the puck stands between two', () => {
  let last = 0; for (let b = 0; b <= 1; b += 0.01) { const c = caught(b); assert.ok(c < 0.5 && c >= last, `${b}: ${c}`); assert.equal(near0(c + caught(-b)), 0); last = c; }
  assert.equal(caught(0), 0); assert.ok(last > 0.4, 'near the catch one sees the next one come');
});
test('Left out: only what leads somewhere stands there, with its own words and signs; what is for later has a small sign beside its word', () => {
  const ring = (Possible: string, Later: string, more: Record<string, Value> = {}, list = false) => { const names = SHORT.slice(0, 4).join('\n'); return arrange(thingsOf(...page({ m: { use: 'button-ring', name: 'Menu', set: { ...(!list && { Items: names }), 'Icon 1': 'Play', 'Icon 2': 'Film', 'Icon 3': 'Star', 'Icon 4': 'Heart', 'Not Possible': 'Left out', Angle: 180, Span: 200, 'Words At': 'Inside', ...more }, in: { Possible: { value: Possible }, Later: { value: Later }, Words: { value: 'A\nB\nC\nD' }, 'Later Sign': { value: 'star' }, ...(list && { Things: { value: names }, Icons: { value: 'Play\nFilm\nStar\nHeart' } }) } } })))[0]!; };
  for (const list of [false, true]) {
    const m = (t: Thing) => more<MenuMore>(t), l = spotsOf(ring('Honey', 'Apples', {}, list)), a = m(ring('Honey', 'Apples', {}, list)), by = (s: string) => l.find(x => x.item === s)!;
    assert.deepEqual(l.map(s => s.item).sort(), ['Apples', 'Honey']); assert.deepEqual([by('Honey').icon, by('Honey').label.lines, by('Apples').icon, by('Apples').label.lines], ['Film', ['B'], 'Heart', ['D']]); assert.deepEqual([a.later, a.laterSign, a.all, a.may], [['Apples'], 'Star', SHORT.slice(0, 4), undefined]);
    for (const s of l) { const b = badgeAt(s), n = s.label; assert.ok(Math.abs(b.x) + b.r <= Math.abs(s.x) + s.w / 2 + 1 && b.r >= 3.6); assert.ok(b.y + b.r < n.y - n.lines.length * n.size / 2, 'not on the word'); }
    assert.deepEqual(m(ring('Honey', 'Apples', { 'Not Possible': 'Faint' }, list)).may, ['Honey', 'Apples']);
  }
  assert.equal(spotsOf(ring('', '')).length, 4, 'nobody has asked');
});
