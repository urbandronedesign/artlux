// The page around a puck, without a page: nothing on nothing, nothing under the hand, nothing off the table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dialText, MEASURES, ringName, sliderName } from '../src/measure.ts';
import { arrange, BAND_MM, doubts, facesOn, nearestSide, pageAngle, polar, PUCK_MM, reach, touches, turned } from '../src/layout.ts';
import type { Thing, Where } from '../src/layout.ts';
import type { Value } from '@artlux/ix-contracts';
import { textWidth, wrap } from '../src/text.ts';
import { buttons, NAMES, room, things, withNodes } from './help.ts';

const T = { w: 1660, h: 930 }, near = (t: Thing) => Math.hypot(Math.max(0, Math.abs(t.x) - t.w / 2), Math.max(0, Math.abs(t.y) - t.h / 2));
function good(l: Thing[], what: string, w?: Where) {
  l.forEach((a, i) => { l.slice(i + 1).forEach(b => assert.ok(!touches(a, b), `${what}: ${a.text} on ${b.text}`)); if (a.look !== 'Ring') assert.ok(near(a) >= BAND_MM, `${what}: ${a.text} under the fingers`); if (w && a.look !== 'Ring') assert.ok(room(a, w) >= 0, `${what}: ${a.text} is off the table by ${room(a, w)}`); });
}

test('1 to 12 buttons find a place by themselves, whatever their names and shapes', () => {
  for (let n = 1; n <= 12; n++) for (const Shape of ['Pill', 'Round', 'Square']) for (const Size of [18, 22, 40]) {
    const l = arrange(things(buttons(n, { set: { Shape, Size } })));
    assert.equal(l.length, n); good(l, `${n} ${Shape} ${Size}`);
    if (n < 7 && Size === 22) assert.ok(reach(l) < 200, `${n} ${Shape}: near the puck, not ${reach(l)}`);
  }
});
test('one is in front of the puck, two are on both sides of the front, and it is the same picture mirrored', () => {
  const [a] = arrange(things(buttons(1))); assert.ok(Math.abs(a!.x) < 0.01 && a!.y < -BAND_MM);
  const [b, c] = arrange(things(withNodes({ b: { use: 'button', name: 'One' }, c: { use: 'button', name: 'One' } }))); assert.ok(b!.x < 0 && Math.abs(b!.x + c!.x) < 0.01 && Math.abs(b!.y - c!.y) < 0.01 && b!.y < 0);
});
test('at every place of the table, on every side, everything stays on it', () => {
  for (const n of [1, 3, 5, 8]) for (const angle of [0, 90, 180, 270, 33]) for (const x of [40, 90, 200, 830, 1570, 1620]) for (const y of [40, 90, 465, 840, 890]) { const w = { ...T, at: { x, y }, angle }; good(arrange(things(buttons(n)), w), `${n} at ${x}, ${y}, ${angle}°`, w); }
});
test('with a ring, a slider, a label and a picture between', () => {
  const p = withNodes({ hour: { use: 'dial', set: { Channel: 'hour' } }, speed: { use: 'dial', set: { Channel: 'speed' } }, title: { use: 'label', name: 'What do you want to see?' }, s: { use: 'dial', set: { Look: 'Slider' } }, pic: { use: 'picture' }, a: { use: 'button', name: 'A' }, b: { use: 'button', name: 'Bee' } }), l = arrange(things(p));
  good(l, 'mixed'); const [r1, r2] = l.filter(t => t.look === 'Ring'); assert.ok(r2!.w > r1!.w); assert.deepEqual([r1!.min, r1!.max, r1!.unit], [0, 24, 'h']);
  for (const [x, y] of [[50, 50], [1610, 880], [830, 890]] as const) { const w = { ...T, at: { x, y }, angle: 0 }; good(arrange(things(p), w), `mixed at ${x}, ${y}`, w); }
  assert.equal(arrange(things(p), { ...T, at: { x: 830, y: 880 }, angle: 0 }).find(t => t.look === 'Ring')!.gap, 0, 'the name of the ring turns away from the edge');
});
test('a dial at an edge or in a corner takes the part of its circle that a finger reaches', () => {
  for (const size of [0, 290]) for (const [x, y] of [[40, 40], [40, 465], [830, 890], [1620, 890]] as const) {
    const w = { ...T, at: { x, y }, angle: 90 }, d = arrange(things(withNodes({ hour: { use: 'dial', set: { Channel: 'hour', Size: size } } })), w)[0]!, way = d.more as { from: number; to: number };
    assert.ok(way.to - way.from >= 40, `${size} at ${x}, ${y}`);
    for (let q = way.from; q <= way.to; q += 3) { const p = turned(polar(d.w / 2, q), 90); assert.ok(x + p.x > 5 && x + p.x < T.w - 5 && y + p.y > 5 && y + p.y < T.h - 5, `${size} at ${x}, ${y}: ${Math.round(q)}°`); }
  }
});
test('groups: a row, a stack, a ring; one in another; a hidden one hides what is in it', () => {
  const page = (Layout: string, more = {}) => arrange(things(withNodes({ g: { use: 'group', set: { Layout, ...more } }, a: { use: 'button', name: 'A', set: { In: 'g' } }, b: { use: 'button', name: 'Bee', set: { In: 'g' } }, c: { use: 'button', name: 'Sea', set: { In: 'g' } } }))), of = (l: Thing[], id: string) => l.find(t => t.node === id)!;
  const row = page('Row'); assert.equal(of(row, 'a').y, of(row, 'c').y); assert.ok(of(row, 'a').x < of(row, 'b').x && of(row, 'b').x < of(row, 'c').x); assert.ok(Math.abs(of(row, 'b').x - of(row, 'a').x - (of(row, 'a').w + of(row, 'b').w) / 2 - 5) < 0.01, 'the gap');
  const stack = page('Stack'); assert.equal(of(stack, 'a').x, of(stack, 'c').x); assert.ok(of(stack, 'a').y < of(stack, 'c').y);
  const ring = page('Ring', { Distance: 100, Angle: 0 }); for (const id of ['a', 'b', 'c']) assert.ok(Math.abs(Math.hypot(of(ring, id).x, of(ring, id).y) - 100) < 0.01); assert.ok(Math.abs(of(ring, 'a').x) < 0.01 && of(ring, 'a').y < 0, 'the first one is in front');
  const deep = arrange(things(withNodes({ g: { use: 'group', set: { Layout: 'Row' }, in: { Show: { value: false } } }, h: { use: 'group', set: { Layout: 'Stack', In: 'g' } }, a: { use: 'button', set: { In: 'h' } }, x: { use: 'button' } }))); assert.equal(of(deep, 'a').hidden, true); assert.equal(of(deep, 'x').hidden, false);
  const loop = arrange(things(withNodes({ g: { use: 'group', set: { In: 'h' } }, h: { use: 'group', set: { In: 'g' } }, a: { use: 'button', set: { In: 'g' } } }))); assert.ok(loop.every(t => Number.isFinite(t.x)), 'two groups in each other end nothing');
});
test('a page the author has drawn stays as drawn, and slides as one piece', () => {
  const at = (x: number, y: number) => ({ set: { Place: { x, y } } }), p = withNodes({ a: { use: 'button', name: 'A', ...at(-80, 0) }, b: { use: 'button', name: 'B', ...at(80, 0) }, c: { use: 'button', name: 'C', ...at(0, 90) } });
  assert.deepEqual(arrange(things(p)).map(t => [t.x, t.y]), [[-80, 0], [80, 0], [0, 90]]);
  for (const angle of [0, 90, 200]) for (const x of [36, 60, 100, 900, 1600, 1624]) for (const y of [36, 100, 500, 880]) {
    const w = { ...T, at: { x, y }, angle }, [a, b, c] = arrange(things(p), w) as [Thing, Thing, Thing];
    for (const t of [a, b, c]) { assert.ok(room(t, w) >= -1e-6, `${t.text} at ${x}, ${y}, ${angle}: ${room(t, w)}`); assert.ok(near(t) >= PUCK_MM, `${t.text} under the puck at ${x}, ${y}, ${angle}`); }
    assert.ok(Math.abs(b.x - a.x - 160) < 1e-6 && Math.abs(c.y - a.y - 90) < 1e-6 && Math.abs(b.y - a.y) < 1e-6, 'one piece');
  }
});
test('what has a place stays, and the others go around it', () => {
  const p = buttons(4); p.pucks.menu!.graph.nodes.b0!.set = { Place: { x: 0, y: -70 } };
  const l = arrange(things(p)); assert.deepEqual([l[0]!.x, l[0]!.y, l[0]!.placed], [0, -70, true]); good(l, 'one is placed');
});
test('the order in the file changes nothing; the order on the canvas does', () => {
  const p = buttons(5), q = structuredClone(p), g = q.pucks.menu!.graph; g.nodes = Object.fromEntries(Object.entries(g.nodes).reverse());
  assert.deepEqual(arrange(things(q)), arrange(things(p))); g.nodes.b4!.at = [0, 0]; assert.equal(arrange(things(q))[0]!.node, 'b4');
});
test('On Page, Show, Lit, Text', () => {
  const p = withNodes({ a: { use: 'button', set: { 'On Page': 'Menu' } }, b: { use: 'button', set: { 'On Page': 'Light' } }, c: { use: 'label', name: 'Name', in: { Show: { value: false } } } }), g = p.pucks.menu!.graph;
  assert.deepEqual(things(p).map(t => [t.node, t.text, t.hidden]), [['a', 'Button', false], ['c', 'Name', true]]); assert.deepEqual(things(p, 'Light').map(t => t.node), ['b', 'c']);
  assert.equal(things(withNodes({ c: { use: 'label', name: 'Name', in: { Text: { value: 'Hello' } } } }))[0]!.text, 'Hello'); assert.ok(g);
});
test('a text is never wider than its button, and only what cannot fit is cut', () => {
  for (const name of NAMES) for (const Shape of ['Pill', 'Round', 'Square']) { const [t] = things(withNodes({ b: { use: 'button', name, set: { Shape, Size: 30 } } })); for (const l of t!.lines) assert.ok(textWidth(l, t!.letters) <= t!.w, `${name} in ${Shape}`); assert.ok(t!.lines.length * t!.letters * 1.18 <= t!.h); if (name.length < 14) assert.equal(t!.cut, false, name); }
  assert.deepEqual(wrap('one two three', 1000, 5, 2).lines, ['one two three']); assert.ok(wrap('one two three', 20, 5, 1).lines[0]!.endsWith('…'));
});
test('the page faces the nearest side where somebody stands, or follows the puck', () => {
  assert.equal(nearestSide({ x: 800, y: 900 }, T), 'bottom'); assert.equal(nearestSide({ x: 800, y: 50 }, T), 'top'); assert.equal(nearestSide({ x: 800, y: 50 }, T, ['bottom', 'left']), 'left'); assert.equal(nearestSide({ x: 800, y: 465 }, T), 'bottom');
  // Who stands on the left looks to the right: their "up" is there.
  const up = (side: 'left' | 'right' | 'top') => turned(polar(1, 0), pageAngle('Nearest side', { angle: 12, turned: 5 }, side)); assert.ok(up('left').x > 0.99); assert.ok(up('right').x < -0.99); assert.ok(up('top').y > 0.99);
  assert.equal(pageAngle('As placed', { angle: 50, turned: 30 }, 'top'), 20); assert.equal(pageAngle('Turns with the puck', { angle: 50, turned: 30 }, 'top'), 50);
  // Turned by the puck, a dial would turn away from who reads it.
  const faces = (Turned: string | null) => facesOn(withNodes({ d: { use: 'dial', ...(Turned && { set: { 'Turned By': Turned } }) }, page: { use: 'puck-page', set: { Faces: 'Turns with the puck' } } }).pucks.menu!.graph);
  assert.deepEqual([faces(null), faces('A finger'), faces('The puck')], ['Turns with the puck', 'Turns with the puck', 'As placed']);
});
test('it says what would not work under a finger', () => {
  const b = (x: number, y: number, Size = 22) => ({ use: 'button', name: `${x}`, set: { Place: { x, y }, Size, Shape: 'Round' } });
  const say = (n: Parameters<typeof withNodes>[0]) => doubts(arrange(things(withNodes(n)))).map(d => `${d.node}: ${d.text}`);
  assert.deepEqual(say({ a: b(0, -90) }), []); assert.deepEqual(say({ a: b(0, -90, 12) }), ['a: Small for a finger: 12 mm, better 18']); assert.deepEqual(say({ a: b(0, -52) }), ['a: Fingers that hold the puck touch it']); assert.deepEqual(say({ a: b(0, -20) }), ['a: Under the puck']);
  assert.deepEqual(say({ a: b(0, -90), b: b(10, -90) }), ['a: Touches 10', 'b: Touches 0']); assert.deepEqual(doubts(arrange(things(buttons(12)))).filter(d => !/cut/.test(d.text)), [], 'what finds its own place is never doubtful');
});
test('names a standing visitor can read: 12 mm letters, smaller only when long; at the side of a corner they stay on the glass', () => {
  assert.equal(ringName('Wind', 65, 180).size, 12); assert.equal(ringName('Wind', 65, 180).cut, false); const long = ringName('The height of the water', 65, 180); assert.ok(long.size < 12 && long.size >= 7.2);
  assert.ok(textWidth(ringName('Volume', 65, 270).lines[0]!, ringName('Volume', 65, 270).size) <= 34.01, 'to the side less room, so smaller'); const t = { min: 0, max: 24, unit: 'h' }; assert.equal(sliderName('Wind', 90, t).size, 12); assert.ok(sliderName('The height of the water in the harbour', 90, t).cut);
});
test('a plate makes a label larger by its edge, and only when it is asked for', () => {
  const one = (set: Record<string, unknown>) => MEASURES['artlux/label@1']!.measure({ text: 'Hello', set: (n: string) => set[n], large: 14 } as never), a = one({}), b = one({ Plate: true }); assert.ok(b.w > a.w && b.h > a.h); assert.equal(b.letters, a.letters); assert.deepEqual([one({ Plate: false }).w, one({ Plate: false }).h], [a.w, a.h]);
});
test('a dial reads its channel, or a number of its own from Lowest to Highest', () => {
  const d = (in_: Record<string, Value> = {}, set: Record<string, Value> = {}) => things(withNodes({ h: { use: 'dial', name: 'Hour', in: Object.fromEntries(Object.entries(in_).map(([k, value]) => [k, { value }])), set: { Channel: 'hour', ...set } } }))[0]!, says = (t: Thing, ...at: number[]) => at.map(v => dialText(v, t));
  const plain = d(); assert.deepEqual(says(plain, 0, 14.4, 24), ['0:00', '14:25', '24:00']); assert.deepEqual([plain.text, plain.bare, plain.min, plain.max, plain.unit], ['Hour', undefined, 0, 24, 'h']);
  // Only what is written changes; how the finger turns it does not.
  const own = d({ Lowest: 1800, Highest: 2000, Unit: 'AD' }); assert.deepEqual(says(own, 0, 12, 24), ['1800 AD', '1900 AD', '2000 AD']); assert.deepEqual([own.min, own.max, own.w], [0, 24, plain.w]);
  assert.deepEqual(says(d({ Lowest: 10, Highest: -10, Unit: 'degrees' }), 0, 12, 24, 30), ['10°', '0°', '-10°', '-10°'], 'backwards too, and never past its end');
  assert.deepEqual(says(d({ Highest: 40 }, { Decimals: '2' }), 0, 6.001, 24), ['0.00', '10.00', '40.00'], 'the unit of the channel is not that of another number'); assert.equal(says(d({ Lowest: 5, Highest: 5 }), 12)[0], '5.00'); assert.equal(says(d({}, { Decimals: '0' }), 14.4)[0], '14 h', 'no clock when somebody asks for decimals'); assert.equal(says(d({ Highest: 1, Unit: 'x' }, { Decimals: '0' }), 9)[0], '0 x');
  assert.equal(d({ Text: 'Year' }).text, 'Year'); assert.equal(d({ 'Show Text': false }).bare, true); assert.equal(d({ Text: 'A name that is much too long for the line of a slider', 'Show Text': false }, { Look: 'Slider' }).cut, false);
});
test('a page can always face one side of the table, whoever stands there and however the puck is turned', () => {
  const up = (f: 'South' | 'West' | 'North' | 'East') => ['left', 'top', 'right', 'bottom'].map(s => { const p = turned(polar(1, 0), pageAngle(f, { angle: 77, turned: 31 }, s as 'left')); return [Math.round(p.x), Math.round(p.y)].map(v => v || 0).join(); });
  // Up on the page is away from the reader.
  assert.deepEqual([up('South'), up('West'), up('North'), up('East')].map(l => [...new Set(l)]), [['0,-1'], ['1,0'], ['0,1'], ['-1,0']]);
});
test('Enabled off: a Button and a Dial are there and pale, and no finger moves them', () => {
  const l = things(withNodes({ a: { use: 'button', in: { Enabled: { value: false } } }, b: { use: 'dial', in: { Enabled: { value: false } } }, c: { use: 'button' } }));
  assert.deepEqual(l.map(t => [t.node, t.touch, !!t.pale, t.hidden]), [['a', false, true, false], ['b', false, true, false], ['c', true, false, false]]);
});
