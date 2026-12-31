// The nodes that draw: names, pictures with a size, lists, and the flat list for the page (plans/artlux-interactive/draw.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { DRAW, LIBRARY, MAX_COPIES } from '@artlux/ix-contracts';
import type { Order, Project, Value } from '@artlux/ix-contracts';
import { drawn, evaluateFrame, inputsOf, nothingDrawn, registry, startFrame, wantedByRoom } from '../src/index.ts';
import type { DrawnState } from '../src/index.ts';
import { at, event, json, n, part, pin, play, project, random, run, visit } from './help.ts';

const set = (use: string, s: Record<string, Value>, i: Record<string, Value> = {}) => n(use, { set: s, in: Object.fromEntries(Object.entries(i).map(([k, value]) => [k, { value }])) }), given = (use: string, i: Record<string, Value>) => set(use, {}, i);
const values = (p: Project, t = 1) => play(p, visit(), [t]).last.values, scene = (node: string, width = 1920, height = 1080, r = 0) => ({ kind: 'scene', run: r, node, width, height }), ref = (of: string, node: string, r = 0) => ({ kind: 'ref', of, run: r, node });
const gave = (values: Record<string, Value>, node = 'a', r = 0) => ({ kind: 'gave', run: r, node, values }) as unknown as Order;
/** Images one after the other, with the page's list. */
function film(p: Project, times: number[], o: { v?: Parameters<typeof play>[1]; orders?: (t: number) => Order[]; edit?: (t: number) => Project; keys?: string[] } = {}) {
  let state = startFrame(), d: DrawnState = nothingDrawn();
  return times.map(t => { const q = o.edit?.(t) ?? p, v = o.v ?? visit(), f = evaluateFrame(q, registry, typeof v === 'function' ? v(t) : v, state, { t, orders: o.orders?.(t) ?? [], pucks: [], touches: [] }), r = drawn(f.values, { values: wantedByRoom(q, f.values), ...(o.keys && { keys: o.keys }) }, d, t); state = f.state; d = r.state; return { ...r, f, names: r.changed.map(x => `${x.run}/${x.node}`).sort() }; });
}

test('each of them gives what its pins say, with nothing wired and without a fault', () => {
  for (const [use, d] of Object.entries(DRAW)) {
    const r = play(project({ a: { use, at: [0, 0] } }), visit(), [1, 2]), v = r.last.values['0/a']!; assert.deepEqual(r.problems, [], use); assert.equal(r.last.values['0/a'], r.frames[0]!.values['0/a'], `${use}: nothing is new, so it is the same object`);
    for (const p of d.out) { if (p.kind === 'event') continue; const x = v[p.name] as { kind?: string; of?: string } | null; if (p.kind === 'picture') assert.ok(x === null || x!.kind === 'scene', use); else if (['number', 'switch', 'point', 'text', 'list', 'transform'].includes(p.kind)) assert.deepEqual(x, p.value); else { const { land, ...name } = x as { land?: unknown }; assert.deepEqual(name, ref(p.kind, 'a')); assert.equal(land !== undefined, p.kind === 'land', 'the name of a land carries it'); } }
  }
});
test('the size of a picture: its own, else that of the first picture that arrives, else 1920 x 1080', () => {
  const v = values(project({ r: set('renderer-2d', { Width: 640.4, Height: 360 }), b: n('blur-fx'), f: n('glow-fx', { in: { Picture: { value: { kind: 'image', file: 'assets/a.png' } } } }), none: n('blur-fx'), mix: n('blend-fx'), off: n('renderer-3d', { in: { Enabled: { value: false } } }), sh: n('shader'), sh2: set('shader', { Width: 10, Code: 'x' }) }, 'r.Picture > b.Picture; b.Picture > mix.Picture 2; f.Picture > mix.Picture'));
  assert.deepEqual([v['0/r'], v['0/b'], v['0/f'], v['0/none'], v['0/mix'], v['0/off'], v['0/sh'], v['0/sh2']].map(x => x!.Picture), [scene('r', 640, 360), scene('b', 640, 360), scene('f'), null, scene('mix'), null, null, scene('sh2', 16, 1080)]);
});
test('Burst of a ParticleSystem reaches the page as a number with its moment, so that one that nobody saw is over', () => {
  const p = project({ p: given('particle-system', { Count: 9 }), r: n('renderer-3d') }, 'p.Entity > r.Scene'), f = film(p, [0, 100, 200, 300, 400], { keys: ['0/r'], orders: t => t === 100 ? [event(t, 0, 'p', 'Burst')] : t === 300 ? [event(t, 0, 'p', 'Burst'), event(t, 0, 'p', 'Burst')] : [] });
  assert.deepEqual(f.map(x => x.f.values['0/p']!.Bursts), [0, 1, 1, 3, 3]); assert.deepEqual(f.map(x => x.changed.find(c => c.node === 'p')?.in['#burst']), [[0, 0], [1, 100], undefined, [3, 300], undefined]);
});

test('From and To of a ParticleSystem: nothing wired is null, wired and nobody there is an empty list, and nobody complains', () => {
  const all = (wires: string, more = {}) => { const f = film(project({ p: n('particle-system'), q: n('particle-system'), t: n('transform-3d'), nobody: n('look-up', { in: { 'Look For': { value: [] } } }), quiet: n('sample-hold', { set: { Kind: 'Transform' } }), crab: n('look-up', { in: { Keys: { value: 'Rock' }, 'Look For': { value: 'Crab' } } }), r: n('renderer-3d'), ...more }, `p.Entity > r.Scene${wires}`), [0, 100], { keys: ['0/r'] }), i = f.at(-1)!.all.get('0/p')!.in; assert.deepEqual(f.at(-1)!.f.problems, [], wires); return [i.From, i.To]; };
  assert.deepEqual(all(''), [null, null]);
  assert.deepEqual(all('; nobody.Value > p.From; nobody.Value > p.To'), [[], []]); assert.deepEqual(all('; t.Transform > p.From; nobody.Value > p.To').map(l => [l].flat().length), [1, 0]);
  assert.deepEqual(all('; nobody.Value > p.From; quiet.Output > p.From'), [[], null], 'two wires with nothing'); assert.deepEqual(all('; quiet.Output > p.From; quiet.Output > p.To'), [[], []], 'a node that says nothing yet');
  const x = [all('; t.Transform > crab.Values; crab.Value > p.From')[0]].flat() as unknown as { m: number[] }[]; assert.equal(x.length, 1); assert.ok(x[0]!.m.slice(0, 11).every(v => v === 0), 'not found: a place without a size, which the page leaves out');
});

test('Reset of a Flock reaches the page as a number, because it hears no events, and the number stays when nothing happens', () => {
  const told = play(project({ f: given('flock', { Count: 9 }) }), visit(), [0, 100, 200, 300, 400], { orders: [event(100, 0, 'f', 'Reset'), event(300, 0, 'f', 'Reset')] }).frames.map(x => x.values['0/f']!.Restarts);
  assert.deepEqual(told, [0, 1, 1, 2, 2]);
});
test('points on a surface: a name on the wire, which only the page can follow; how many there are comes back a frame later', () => {
  const p = project({ ball: n('sphere'), s: given('scatter', { Count: 40 }), c: n('copy-to-points'), more: n('box'), r: n('renderer-3d'), half: n('multiply', { in: { B: { value: 0.5 } } }) }, 'ball.Entity > s.Entities; s.Points > c.Points; s.Points > more.Transform; ball.Entity > c.Entities; c.Entity > r.Scene; more.Entity > r.Scene; s.Found > half.A');
  const f = film(p, [1, 2, 3], { keys: ['0/r'], orders: t => t === 2 ? [gave({ Found: 40 }, 's')] : [] }), last = f.at(-1)!;
  assert.deepEqual(f[0]!.f.values['0/s']!.Points, ref('points', 's')); assert.deepEqual([f[0]!.f.values['0/half']!.Result, last.f.values['0/half']!.Result], [0, 20]);
  const of = (k: string) => last.all.get(k)!.in; assert.deepEqual(of('0/c').Points, ref('points', 's')); assert.deepEqual(of('0/more').Transform, ref('points', 's')); assert.deepEqual([...last.all.keys()].sort(), ['0/ball', '0/c', '0/more', '0/r', '0/s'], 'the page is told of all that lies behind a name');
  const flat = values(project({ g: given('grid-spread', { Columns: 2, Rows: 1 }), c: n('copy-to-points') }, 'g.Points > c.Points')); assert.equal(flat['0/c']!.Entity !== null, true);
});
test('ThreeJS: a picture in 3D and 2D, things on the table, nothing without code', () => {
  const v = (s: Record<string, Value>) => values(project({ a: set('three', s) }))['0/a']!;
  assert.deepEqual([v({}).Picture, v({ Code: ' ' }).Picture, v({ Code: 'x', Width: 99999 }).Picture, v({ Code: 'x', Space: '2D', Height: 300 }).Picture], [null, null, scene('a', 4096), scene('a', 1920, 300)]);
  const t = v({ Code: 'x', Space: 'Table' }); assert.deepEqual(t.Entity, ref('entity', 'a')); assert.ok(!('Picture' in t));
});

// ── what the code gives ──
const PINS = JSON.stringify({ inputs: [{ name: 'Size', kind: 'number', value: 3 }], outputs: [{ name: 'H', kind: 'number', value: 7, max: 100 }, { name: 'W', kind: 'choice', choices: ['a', 'b'] }, { name: 'L', kind: 'list' }] });
const three = (s: Record<string, Value> = {}) => project({ a: set('three', { Pins: PINS, Code: 'x', ...s }) }), H = (f: { values: Record<string, Record<string, Value>> }) => f.values['0/a']!.H;
for (const use of ['three', 'layer', 'touch-3d']) test(`${use}: an output starts at its pin, holds what was given, is saved, and starts again with its run`, () => {
  const name = use === 'touch-3d' ? 'Which' : 'H', p = project({ a: use === 'touch-3d' ? n(use) : set(use, { Pins: PINS }) }), of = (r: ReturnType<typeof play>) => r.of('0/a', name), start = use === 'touch-3d' ? 0 : 7;
  const orders = [{ ...gave({ [name]: 5 }), t: 2 }, { ...gave({ [name]: 6 }), t: 2 }] as never[];
  for (const save of [false, true]) { const r = play(p, visit(), [1, 2, 3, 4], { orders, save }); assert.deepEqual(of(r), [start, 6, 6, 6]); assert.deepEqual(r.problems, []); }
  assert.deepEqual(of(play(p, visit(), [1, 2, 3], { orders: [{ ...gave({ [name]: 5 }), t: 2 }, { t: 3, kind: 'newVisit' }] as never[] })), [start, 5, start]);
});
test('what does not fit is dropped and said until it is right, or until the code is another one', () => {
  const r = play(three(), visit(), [1, 2, 3, 4, 5], { orders: [{ ...gave({ H: 'x', W: 'c', No: 1, L: null, constructor: 1 }), t: 2 }, { ...gave({ H: 500, W: 'b', L: [1, 2] }), t: 4 }] as never[] }), said = r.frames.map(f => f.problems.map(p => p.text).join());
  assert.equal(said[0], ''); assert.match(said[1]!, /"H" something that is not a number.*"W".*"No", which is not an output.*"L" something.*"constructor"/); assert.equal(said[1], said[2]); assert.match(said[3]!, /^[^;]*"No"[^;]*;[^;]*"constructor"/); assert.doesNotMatch(said[3]!, /"H"/);
  assert.deepEqual([H(r.frames[1]!), H(r.last), r.last.values['0/a']!.W, r.last.values['0/a']!.L], [7, 100, 'b', [1, 2]], 'and the limits of its pin hold');
  const f = film(three(), [1, 2, 3], { orders: t => (t === 1 ? [gave({ No: 1, H: 5 })] : []), edit: t => three({ Code: t < 3 ? 'x' : 'y' }) }); assert.deepEqual(f.map(x => x.f.problems.length), [1, 1, 0]); assert.deepEqual(f.map(x => H(x.f)), [5, 5, 5], 'typing puts nothing back');
});
test('while the author types: a pin more keeps the others, broken pins forget nothing, a pin that goes takes its value, another Space begins again', () => {
  const more = JSON.stringify({ outputs: [...JSON.parse(PINS).outputs, { name: 'N', kind: 'number' }] }), without = '{"outputs":[]}';
  const go = (steps: Record<string, Value>[]) => film(three(), steps.map((_, i) => i + 1), { orders: t => (t === 1 ? [gave({ H: 5 })] : []), edit: t => three(steps[t - 1]!) }).map(x => H(x.f));
  assert.deepEqual(go([{}, { Pins: more }, { Pins: '{' }, {}, { Pins: without }, {}]), [5, 5, undefined, 5, undefined, 7]); assert.deepEqual(go([{}, { Space: '2D' }, {}]), [5, 7, 7]);
});
test('a node without code of its own that is given something says so, and goes on', () => { const r = play(project({ a: n('lfo') }), visit(), [1], { orders: [{ ...gave({ Wave: 5 }), t: 1 }] as never[] }); assert.equal(r.problems.length, 1); assert.notEqual(r.last.values['0/a']!.Wave, 5); });

// ── lists ──
const out = (use: string, i: Record<string, Value>, o: string, s: Record<string, Value> = {}) => { const r = play(project({ a: set(use, s, i) }), visit(), [1]); return { v: r.last.values['0/a']![o]!, said: r.problems.map(p => p.text).join() }; };
test('the spreads: count, width, phase, and the same chance each time', () => {
  assert.deepEqual(out('linear-spread', { Width: 100, Count: 4 }, 'Values').v, [-37.5, -12.5, 12.5, 37.5]); assert.deepEqual(out('linear-spread', { Width: 100, Count: 4, Phase: 0.25, Centre: 1 }, 'Values').v, [-11.5, 13.5, 38.5, -36.5]);
  const l = out('random-spread', { Width: 10, Centre: 5, Count: 2000, Seed: 3 }, 'Values').v as number[]; assert.deepEqual(l, out('random-spread', { Width: 10, Centre: 5, Count: 2000, Seed: 3 }, 'Values').v); assert.notDeepEqual(l, out('random-spread', { Width: 10, Centre: 5, Count: 2000, Seed: 4 }, 'Values').v);
  assert.ok(Math.min(...l) >= 0 && Math.max(...l) <= 10 && Math.abs(l.reduce((a, b) => a + b) / 2000 - 5) < 0.3); assert.deepEqual(l.slice(0, 5), out('random-spread', { Width: 10, Centre: 5, Count: 5, Seed: 3 }, 'Values').v, 'more of them move none that is there');
  assert.deepEqual(out('grid-spread', { Columns: 2, Rows: 2, Width: 100, Height: 40 }, 'Points').v, [{ x: -25, y: -10 }, { x: 25, y: -10 }, { x: -25, y: 10 }, { x: 25, y: 10 }]);
  const c = out('circular-spread', { Count: 4, Radius: 10 }, 'Points').v as { x: number; y: number }[]; assert.deepEqual(c.map(p => [Math.round(p.x), Math.round(p.y)].map(v => v + 0)), [[0, -10], [10, 0], [0, 10], [-10, 0]]); assert.deepEqual(out('circular-spread', { Count: 4 }, 'Angle').v, [0, 90, 180, 270]);
  for (const use of ['linear-spread', 'random-spread', 'circular-spread']) for (const [name, v] of Object.entries(values(project({ a: given(use, { Count: 0 }) }))['0/a']!)) assert.deepEqual(v, [], `${use} ${name}`);
});
test('a node that computes: as many as the longest, a shorter one starts again, each within its limits; an empty one gives none', () => {
  assert.deepEqual(out('add', { A: [1, 2, 3], B: [10, 20] }, 'Result').v, [11, 22, 13]); assert.deepEqual(out('multiply', { A: [1, 2], B: 3 }, 'Result').v, [3, 6]); assert.deepEqual(out('subtract', { A: 1, B: [] }, 'Result').v, []);
  assert.deepEqual(out('map-range', { Input: [0, 5, 20], 'In Max': 10, 'Out Max': [1, 2] }, 'Output').v, [0, 1, 1]); assert.deepEqual(out('hour-to-value', { Hour: [0, 12, 99] }, 'Value').v, [0, 1, out('hour-to-value', { Hour: 24 }, 'Value').v]);
  const d = out('divide', { A: [1, 4, 5], B: [2, 0, 5] }, 'Result'); assert.deepEqual(d.v, [0.5, 0, 1]); assert.match(d.said, /B is 0/); assert.deepEqual(out('multiply', { A: [1e308, 1], B: 1e308 }, 'Result').v, [0, 1e308]);
  assert.deepEqual(out('value-to-colour', { Value: [0, 0.5] }, 'Colour').v, [{ r: 0, g: 0, b: 0 }, { r: 0.5, g: 0.5, b: 0.5 }]);
  for (const use of ['transform-2d', 'transform-3d']) { const many = out(use, { At: [{ x: 1, y: 2 }, { x: 3, y: 4 }], 'Translate Y': [0, 5, 6] }, 'Transform').v as Value[]; assert.deepEqual(many, [[{ x: 1, y: 2 }, 0], [{ x: 3, y: 4 }, 5], [{ x: 1, y: 2 }, 6]].map(([At, y]) => out(use, { At: At!, 'Translate Y': y! }, 'Transform').v)); }
  assert.deepEqual((out('lfo', { Shift: [0, 0.25, 0.5], Speed: 0 }, 'Wave').v as number[]).map(x => Math.round(x * 1e9) / 1e9), [0.5, 1, 0.5]); assert.deepEqual(out('lfo', { Shift: [0.25, 1.5, -0.25], Speed: 0 }, 'Phase').v, [0.25, 0.5, 0.75]);
});
test('Cons joins, GetSlice picks', () => {
  const v = values(project({ a: given('linear-spread', { Count: 2, Width: 2 }), k: given('add', { A: 9 }), c: n('cons'), g: given('get-slice', { Index: -1 }) }, 'a.Values > c.Input; k.Result > c.Input; c.List > g.List')); assert.deepEqual([v['0/c'], v['0/g']], [{ List: [-0.5, 0.5, 9], Count: 3 }, { Value: 9, Count: 3 }]);
  assert.deepEqual(values(project({ k: given('add', { A: 9 }), c: n('cons') }, 'k.Result > c.Input'))['0/c'], { List: [9], Count: 1 }); assert.deepEqual(values(project({ c: n('cons') }))['0/c'], { List: [], Count: 0 });
  assert.deepEqual(out('get-slice', { List: [1, 2, 3], Index: [0, 4] }, 'Value').v, [1, 2]); assert.equal(out('get-slice', { List: [] }, 'Value').v, 0);
  const p = [{ x: 1, y: 2 }]; assert.deepEqual(out('get-slice', { List: p }, 'Value', { Kind: 'Point' }).v, p[0]); const no = out('get-slice', { List: p }, 'Value'); assert.equal(no.v, 0); assert.match(no.said, /choose what it is in Kind/);
  const T = out('transform-2d', { At: [{ x: 1, y: 2 }, { x: 3, y: 4 }] }, 'Transform').v as Value[], set = { Kind: 'Transform' }; assert.deepEqual(out('get-slice', { List: T, Index: 1 }, 'Value', set).v, T[1]); assert.deepEqual(out('get-slice', { List: T, Index: [1, 0] }, 'Value', set).v, [T[1], T[0]]);
  assert.deepEqual((out('get-slice', { List: [] }, 'Value', set).v as { m: number[] }).m, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); assert.match(out('get-slice', { List: p }, 'Value', set).said, /choose what it is in Kind/);
});
test('Sum: the average, the smallest and the largest, and where they stand', () => {
  const l = (Input: Value[]) => ['Average', 'Smallest', 'Largest', 'Smallest At', 'Largest At'].map(k => out('sum', { Input }, k).v);
  assert.deepEqual(l([4]), [4, 4, 4, 0, 0]); assert.deepEqual(l([3, 8, 8, 1, 1]), [4.2, 1, 8, 3, 1], 'of two alike the first one'); assert.deepEqual(l([-5, -2, -9]), [-16 / 3, -9, -2, 2, 1]);
  assert.deepEqual(l([2, 'x', 6]), [4, 2, 6, 0, 2], 'what is left out keeps its place'); assert.deepEqual(l(['x']), [0, 0, 0, -1, -1]); assert.deepEqual(l([false, true]), [0.5, 0, 1, 0, 1]);
});
test('Sum adds up lists, wires and switches, and says what it leaves out', () => {
  assert.deepEqual(values(project({ a: given('linear-spread', { Count: 2, Width: 2 }), k: given('add', { A: 9 }), s: n('sum') }, 'a.Values > s.Input; k.Result > s.Input'))['0/s'], { Sum: 9, Count: 3, Average: 3, Smallest: -0.5, Largest: 9, 'Smallest At': 0, 'Largest At': 2 }); assert.deepEqual(values(project({ s: n('sum') }))['0/s'], { Sum: 0, Count: 0, Average: 0, Smallest: 0, Largest: 0, 'Smallest At': -1, 'Largest At': -1 });
  assert.equal(out('sum', { Input: [true, false, true, 0.5] }, 'Sum').v, 2.5); const no = out('sum', { Input: [1, 'two', 3] }, 'Sum'); assert.equal(no.v, 4); assert.match(no.said, /1 of the 3 are no numbers/); const big = out('sum', { Input: [1e308, 1e308] }, 'Sum'); assert.equal(big.v, 0); assert.match(big.said, /too large/);
});
test('where one value is wanted: the first of a list, with a hint; and never more than can be copied', () => {
  const r = play(project({ a: given('add', { A: [3, 4] }), l: n('lfo'), one: given('add', { A: [2] }), m: n('lfo') }, 'a.Result > l.Speed; one.Result > m.Speed'), visit(), [1000]); assert.deepEqual(r.problems.map(p => [p.level, p.node, /first of the 2/.test(p.text)]), [['warning', 'l', true]]); assert.ok(Math.abs((r.last.values['0/m']!.Wave as number) - 0.5) < 1e-9);
  const long = Array.from({ length: MAX_COPIES + 5 }, (_, i) => i), s = play(project({ a: given('add', { A: long }) }), visit(), [1, 2]); assert.equal((s.last.values['0/a']!.Result as Value[]).length, MAX_COPIES);
});
test('a long list is made once and shared, not copied in each image', () => {
  const p = project({ s: given('random-spread', { Count: 10000 }), k: n('add'), c: n('cons'), b: n('point-light'), r: n('renderer-3d'), t: n('lfo'), u: given('cons', {}) }, 's.Values > k.A; s.Values > c.Input; k.Result > c.Input; s.Values > b.X; b.Entity > r.Scene; s.Values > u.Input'), f = film(p, [1, 2, 3], { keys: ['0/r'] });
  for (const k of ['0/s', '0/k', '0/c', '0/b', '0/u']) assert.equal(f[2]!.f.values[k], f[0]!.f.values[k], k); assert.equal(inputsOf(f[2]!.f.values['0/b']!)!.X, f[0]!.f.values['0/s']!.Values); assert.equal(f[0]!.f.values['0/u']!.List, f[0]!.f.values['0/s']!.Values);
  assert.deepEqual(f.map(x => x.names), [['0/b', '0/r'], [], []]); assert.equal((f[0]!.f.values['0/c']!.List as Value[]).length, 10000); assert.deepEqual(f.map(x => x.f.problems.length), f.map(x => x.f.problems.length).fill(f[0]!.f.problems.length), 'what is wrong is said in every image');
});

// ── for the page ──
const room = { format: 1, outputs: { wall: { kind: 'screen' as const, name: 'Wall', width: 100, height: 100 } } }, wall = set('screen', { Output: 'wall' });
test('only what is needed, flat, with settings; what did not change keeps its object; what is not needed any more is named', () => {
  const p = (x = 1, more = '') => project({ l: n('lfo'), b: given('box', { 'Size Y': x }), m: n('pbr-material'), r: set('renderer-3d', { Width: 200, Height: 100 }), blur: n('blur-fx'), w: wall, alone: n('sphere'), look: n('circle') }, `m.Material > b.Material; l.Wave > b.Size X; b.Entity > r.Scene; r.Picture > blur.Picture; blur.Picture > w.Picture${more}`, { room });
  const f = film(p(), [1, 2, 3], { keys: ['0/look', '0/nobody'], edit: t => t < 3 ? p() : { ...p(), root: { ...p().root, wires: p().root.wires.filter(w => w.to[0] !== 'b') } } });
  assert.deepEqual(f.map(x => x.names), [['0/b', '0/blur', '0/look', '0/m', '0/r'], ['0/b'], ['0/b']]); assert.deepEqual(f.map(x => x.gone), [[], [], ['0/m']]);
  const r = f[0]!.all.get('0/r')!; assert.deepEqual([r.use, r.since, r.set.Width, r.in.Scene, r.in.Opacity], ['artlux/renderer-3d@1', 0, 200, ref('entity', 'b'), 1]); assert.equal(f[1]!.all.get('0/r'), r); assert.deepEqual(f[0]!.all.get('0/blur')!.in.Picture, scene('r', 200, 100), 'a filter has two pins called Picture: this is what arrives');
});
test('a film that goes into a shader keeps its exact time', () => {
  const p = project({ t: n('timeline', { set: { Length: 9000 }, in: { 'Film 1': { value: 'assets/a.mp4' } } }), b: n('blur-fx'), w: wall }, 't.Picture > b.Picture; b.Picture > w.Picture', { room });
  assert.deepEqual(film(p, [1000, 1016, 1033]).map(x => (x.all.get('0/b')!.in.Picture as { time: number }).time), [1000, 1016, 1033]);
});
test('a fade between two blocks: the nodes of the old one stay as they were, its film plays on, and then they go', () => {
  const b = (id: string, use: string) => part(id, [], [pin('P', 'picture'), pin('E', 'entity' as never)], { t: n('timeline', { set: { Length: 9000 }, in: { 'Film 1': { value: 'assets/a.mp4' } } }), f: n(use), e: n('box') }, 't.Picture > f.Picture; f.Picture > out.P; e.Entity > out.E');
  const machine = { first: 'x', states: { x: { name: 'X', at: [0, 0] as [number, number], play: 'one' }, y: { name: 'Y', at: [0, 0] as [number, number], play: 'two' } }, arrows: [] };
  const p = project({ au: n('automata', { machine }), one: n('block:one'), two: n('block:two'), r: n('renderer-3d'), w: wall, t: set('table', {}) }, 'au.P > w.Picture; au.E > r.Scene; au.E > t.3D Scene', { room, blocks: { one: b('one', 'blur-fx'), two: b('two', 'glow-fx') } });
  const first = visit([run(1, 'block:one', 'one', { by: '0/au' })], { machines: { '0/au': at('x') } }), second = visit([run(2, 'block:two', 'two', { by: '0/au', since: 1000 })], { machines: { '0/au': { ...at('y'), since: 1000, fade: 1000 } } });
  const f = film(p, [900, 1000, 1200, 1400, 1600, 2100], { v: t => (t <= 1000 ? first : second) }), has = (i: number) => [...f[i]!.all.keys()].sort();
  assert.deepEqual(has(1), ['1/e', '1/f']); assert.deepEqual(has(3), ['1/e', '1/f', '2/f']); assert.deepEqual(has(4), ['1/f', '2/e', '2/f'], 'a thing cannot be half there: it changes in the middle'); assert.deepEqual(has(5), ['2/e', '2/f']); assert.deepEqual(f[5]!.gone, ['1/f']);
  assert.deepEqual([1, 2, 3, 4].map(i => (f[i]!.all.get('1/f')!.in.Picture as { time: number }).time), [1000, 1200, 1400, 1600]); assert.equal(f[3]!.all.get('1/e'), f[1]!.all.get('1/e'));
});
test('a ring of pictures goes through a Feedback, and only there', () => {
  const p = (use: string) => project({ r: set('renderer-2d', { Width: 300, Height: 200 }), f: n(use), b: n('blend-fx'), w: wall }, 'r.Picture > b.Picture; b.Picture > f.Picture; f.Picture > b.Picture 2; b.Picture > w.Picture', { room }), f = film(p('feedback-fx'), [1, 2, 3]);
  assert.deepEqual(f.flatMap(x => x.f.problems), []); assert.deepEqual(f[2]!.f.values['0/f']!.Picture, scene('f', 300, 200)); assert.deepEqual(f[2]!.all.get('0/f')!.in.Picture, scene('b', 300, 200)); assert.deepEqual(f[2]!.names, []); assert.match(play(p('blur-fx'), visit(), [1]).problems.map(x => x.text).join(), /A Feedback breaks the loop/);
  assert.deepEqual(values(project({ r: set('renderer-2d', { Width: 300, Height: 200 }), f: n('feedback-fx') }, 'r.Picture > f.Picture'))['0/f']!.Picture, scene('f', 300, 200), 'without a ring at once');
});
test('names go through blocks, and into the 3D Scene of the table together with a Layer', () => {
  const p = project({ b: n('block:x'), l: set('layer', {}, { Scene: 'assets/s' }), t: set('table', {}) }, 'b.E > t.3D Scene; l.3D Scene > t.3D Scene', { blocks: { x: part('x', [], [pin('E', 'entity' as never)], { a: n('box') }, 'a.Entity > out.E') } }), v = visit([run(1, 'block:x', 'b')]);
  const f = film(p, [1], { v })[0]!; assert.deepEqual(f.f.problems, []); assert.deepEqual(f.f.values['0/t']!['3D Scene'], [ref('entity', 'a', 1), { kind: 'scene', run: 0, node: 'l' }]); assert.deepEqual([...f.all.keys()], ['1/a']);
});
test('a paint is no material: the wire gives nothing, and it is said', () => { const r = play(project({ f: n('fill-paint'), b: n('box') }, 'f.Paint > b.Material'), visit(), [1]); assert.equal(r.problems.length, 1); assert.match(r.problems[0]!.text, /Material cannot use/); });
test('the frame before is only a shortcut: the same numbers without it', () => {
  const rnd = random(5), uses = ['add', 'multiply', 'divide', 'map-range', 'transform-2d', 'linear-spread', 'cons', 'get-slice', 'box', 'blur-fx', 'lfo'];
  for (let k = 0; k < 200; k++) {
    const ids = Array.from({ length: 6 }, (_, i) => `n${i}`), nodes = Object.fromEntries(ids.map(id => [id, n(uses[Math.floor(rnd() * uses.length)]!)])), L = (id: string) => LIBRARY[nodes[id]!.use]!;
    const wire = () => { const a = Math.floor(rnd() * 5), b = a + 1 + Math.floor(rnd() * (5 - a)), o = L(`n${a}`).out, i = L(`n${b}`).in; return { from: [`n${a}`, o[Math.floor(rnd() * o.length)]!.name] as [string, string], to: [`n${b}`, i[Math.floor(rnd() * i.length)]!.name] as [string, string] }; };
    const p = { ...project(nodes), root: { nodes, wires: Array.from({ length: 8 }, wire) } }, a = play(p, visit(), [1, 50, 60, 900]), b = play(p, visit(), [1, 50, 60, 900], { save: true }); assert.deepEqual(json(b.frames), json(a.frames));
  }
});
test('1000 nodes that draw: the list for the page costs little', () => {
  const nodes: Project['root']['nodes'] = { r: n('renderer-3d'), l: n('lfo') }, wires: string[] = []; for (let i = 0; i < 1000; i++) { nodes[`b${i}`] = n('box'); wires.push(`b${i}.Entity > r.Scene`); if (i % 10 === 0) wires.push(`l.Wave > b${i}.Size X`); }
  const p = project(nodes, wires.join('; ')); let state = startFrame(), d = nothingDrawn(), graph = 0; const spent: number[] = [];
  for (let k = 0; k < 200; k++) { const a = performance.now(), f = evaluateFrame(p, registry, visit(), state, { t: k * 16, orders: [], pucks: [], touches: [] }), b = performance.now(), r = drawn(f.values, { keys: ['0/r'] }, d, k * 16), c = performance.now(); state = f.state; d = r.state; if (k >= 50) { graph += b - a; spent.push(c - b); } if (k > 0) assert.equal(r.changed.length, 100); }
  console.log(`1000 nodes: graph ${(graph / 150).toFixed(2)} ms, list for the page ${spent.sort((x, y) => x - y)[14]!.toFixed(2)} ms`);
  // The fastest tenth: a busy PC only makes a time longer, and slow code makes all of them long.
  assert.ok(spent[14]! < 2, `${spent[14]} ms`);
});

// ── the nodes between lists and drawing ──
const one = (use: string, i: Record<string, Value>, out: string) => values(project({ a: given(use, i) }))['0/a']![out], round = (v: Value | undefined): unknown => typeof v === 'number' ? Math.round(v * 1e6) / 1e6 + 0 : Array.isArray(v) ? v.map(round) : typeof v === 'object' && v ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x as Value)])) : v;
test('Modulo, Power, Absolute, Sine and Cosine: one, a list, and no answer', () => {
  assert.deepEqual([one('modulo', { A: 7, B: 3 }, 'Result'), one('modulo', { A: -1, B: 3 }, 'Result'), one('modulo', { A: 5, B: 0 }, 'Result'), one('modulo', { A: 1e308, B: 1e-308 }, 'Result'), one('modulo', { A: -1e-20, B: 1 }, 'Result'), one('modulo', { A: [0, 1, 2, 3, 4], B: 2 }, 'Result')], [1, 2, 0, 0, 0, [0, 1, 0, 1, 0]]);
  assert.deepEqual([one('power', { A: 3 }, 'Result'), one('power', { A: -4, B: 0.5 }, 'Result'), one('power', { A: 0, B: -1 }, 'Result'), one('power', { A: 1e300 }, 'Result'), one('power', { A: [1, 2, 3], B: 3 }, 'Result')], [9, 0, 0, 0, [1, 8, 27]]);
  assert.deepEqual([one('absolute', { Input: -3 }, 'Output'), one('absolute', { Input: [-1, 2] }, 'Output')], [3, [1, 2]]);
  const quarters = [0, 0.25, 0.5, 0.75, 1, 12.25, -0.25]; assert.deepEqual([one('sine', { Input: quarters }, 'Output'), one('cosine', { Input: quarters }, 'Output')], [[0, 1, 0, -1, 0, 1, -1], [1, 0, -1, 0, 1, 0, 0]]);
  assert.equal(round(one('sine', { Input: 1 / 12 }, 'Output')), 0.5); assert.equal(round(one('cosine', { Input: 1 / 6 }, 'Output')), 0.5);
});
test('Point (Join), Point (Split) and FromHSL', () => {
  assert.deepEqual([one('point-join', { X: 3, Y: -4 }, 'Point'), one('point-join', { X: [1, 2, 3], Y: 5 }, 'Point')], [{ x: 3, y: -4 }, [{ x: 1, y: 5 }, { x: 2, y: 5 }, { x: 3, y: 5 }]]);
  assert.deepEqual([one('point-split', { Point: [{ x: 1, y: 2 }, { x: 3, y: 4 }] }, 'Y'), one('point-split', { Point: { x: 1, y: 2 } }, 'X')], [[2, 4], 1]);
  const c = (i: Record<string, Value>) => round(one('from-hsl', i, 'Colour')); assert.deepEqual([c({}), c({ Hue: 1 / 3 }), c({ Hue: -1 / 3 }), c({ Hue: 1 / 6 }), c({ Lightness: 0 }), c({ Lightness: 1 }), c({ Saturation: 0, Lightness: 0.4 }), c({ Lightness: 0.25 })], [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [0, 0, 0], [1, 1, 1], [0.4, 0.4, 0.4], [0.5, 0, 0]].map(([r, g, b]) => ({ r, g, b })));
  assert.deepEqual(c({ Hue: [0, 0.5] }), [{ r: 1, g: 0, b: 0 }, { r: 0, g: 1, b: 1 }]);
});
test('FormatNumber: as one reads it; a list of numbers becomes the words of a Text', () => {
  const f = (i: Record<string, Value>) => one('format-number', i, 'Text');
  assert.deepEqual([f({}), f({ Value: 7, Digits: 3 }), f({ Value: 3.14159, Decimals: 2 }), f({ Value: -2.5, Decimals: 1, Digits: 2 }), f({ Value: -0.2 }), f({ Value: 42, Before: 'No. ', After: ' km' }), f({ Value: 0.05, Decimals: 1 })], ['0', '007', '3.14', '-02.5', '0', 'No. 42 km', '0.1']);
  const p = project({ l: given('linear-spread', { Count: 5, Centre: 3, Width: 5 }), x: given('linear-spread', { Count: 5 }), t: given('format-number', { After: ' h' }), j: n('point-join'), w: n('text-2d'), r: n('renderer-2d') }, 'l.Values > t.Value; t.Text > w.Text; x.Values > j.X; j.Point > w.At; w.Layer > r.Layers'), r = film(p, [1, 2], { keys: ['0/r'] });
  assert.deepEqual([r[0]!.all.get('0/w')!.in.Text, (r[0]!.all.get('0/w')!.in.At as Value[]).length], [['1 h', '2 h', '3 h', '4 h', '5 h'], 5]); assert.deepEqual(r[1]!.names, []);
});
test('LocalTime: what the caller says, and noon on a Monday without it', () => {
  const at = (clock?: { ms: number; day: number }) => { const { values, problems } = evaluateFrame(project({ c: n('local-time') }), registry, visit(), startFrame(), { t: 1, orders: [], pucks: [], touches: [], ...(clock && { clock }) }), v = values['0/c']!; assert.deepEqual(problems.map(p => /nobody has said what time/.test(p.text)), clock ? [false] : [true]); return [round(v.Hours), round(v.Minutes), round(v.Seconds), v.Day, v.Time]; };
  assert.deepEqual(at(), [12, 0, 0, 1, '12:00']); assert.deepEqual(at({ ms: ((14 * 60 + 5) * 60 + 30.5) * 1000, day: 5 }), [14.091806, 5.508333, 30.5, 5, '14:05']);
  assert.deepEqual(at({ ms: 86_399_999, day: 7 }), [24, 59.999983, 59.999, 7, '23:59']); assert.deepEqual(at({ ms: 86_400_000, day: 1 }).slice(4), ['00:00']); assert.deepEqual(at({ ms: NaN, day: 9 }), [12, 0, 0, 1, '12:00']);
  const on = (clock?: { ms: number; day: number; date?: string }) => { const { values, problems } = evaluateFrame(project({ c: n('local-time') }), registry, visit(), startFrame(), { t: 1, orders: [], pucks: [], touches: [], ...(clock && { clock }) }), v = values['0/c']!; return [v.Date, v.Year, v.Month, v['Day Of Month'], v.Day, problems.map(p => p.text).join()]; };
  assert.deepEqual(on({ ms: 0, day: 4, date: '2026-12-31' }), ['2026-12-31', 2026, 12, 31, 4, '']); assert.deepEqual(on().slice(0, 5), ['2024-01-01', 2024, 1, 1, 1]);
  const old = on({ ms: 0, day: 4 }); assert.deepEqual(old.slice(0, 5), ['', 0, 0, 0, 4]); assert.match(String(old[5]), /kept without a date/);
});
test('Stopwatch: seconds of its run; another speed never makes it jump, at any frame rate; Reset counts from its own moment', () => {
  const run = (times: number[], speed: (t: number) => number, resets: number[] = []) => {
    let s = startFrame(); const l: number[] = [];
    // A Reset is heard one frame late, as every event.
    for (const [k, t] of times.entries()) { const from = times[k - 1] ?? 0, orders = resets.filter(r => r > (times[k - 2] ?? -1) && r <= from).map(r => ({ t: r, kind: 'event' as const, run: 0, node: 'c', pin: 'Reset' })), r = evaluateFrame(project({ c: n('stopwatch', { in: { Speed: { value: speed(t) } } }) }), registry, visit(), s, { t, orders, pucks: [], touches: [] }); assert.deepEqual(r.problems, []); s = r.state; l.push(r.values['0/c']!.Time as number); }
    return l;
  }, every = (ms: number, to: number) => Array.from({ length: to / ms }, (_, k) => (k + 1) * ms), near = (a: number, b: number, by = 1e-6) => assert.ok(Math.abs(a - b) < by, `${a} and ${b}`);
  for (const ms of [4, 10, 50]) near(run(every(ms, 3000), () => 1).at(-1)!, 3);
  // Speed goes evenly from 1 to 4 in 3 s: 7.5 s have gone by, however often it is looked at.
  for (const ms of [4, 10, 50]) near(run(every(ms, 3000), t => 1 + t / 1000).at(-1)!, 7.5, 0.03);
  const jump = run(every(10, 2000), t => (t <= 1000 ? 1 : 50)); for (const [k, v] of jump.entries()) if (k) assert.ok(v - jump[k - 1]! <= 0.5 + 1e-9, 'it jumps');
  assert.equal(run(every(10, 2000), () => 0).at(-1), 0); near(run(every(10, 1000), () => -1).at(-1)!, -1);
  for (const ms of [4, 10, 50]) near(run(every(ms, 3000), () => 2, [1000]).at(-1)!, 4);
});
test('things that a Cons holds together, where one thing is wanted: the first of them, and one fault is said once', () => {
  const say = (from: string) => play(project({ l: n('box'), m: n('sphere'), c: n('cons'), i: given('from-hsl', {}), j: given('from-hsl', {}), b: n('box'), r: n('renderer-3d') }, from), visit(), [1]);
  const good = say('l.Entity > c.Input; m.Entity > c.Input; c.List > r.Camera'), bad = say('i.Colour > c.Input; j.Colour > c.Input; c.List > b.Material');
  assert.equal(good.problems.length, 1); assert.match(good.problems[0]!.text, /cannot use/); assert.equal(bad.problems.length, 1); assert.match(bad.problems[0]!.text, /cannot use/);
  const one = play(project({ l: n('camera'), m: n('camera'), c: n('cons'), r: n('renderer-3d') }, 'l.Camera > c.Input; m.Camera > c.Input; c.List > r.Camera'), visit(), [1]);
  assert.deepEqual(one.problems.map(p => p.text.replace(/^[^:]*: /, '')), ['Camera takes one value: it uses the first of the 2 that arrive']); assert.deepEqual(inputsOf(one.last.values['0/r']!)!.Camera, ref('camera', 'l'));
});
test('FilmInfo: seconds, whatever letters the file is written with; 0 while nobody knows', () => {
  const at = (films?: Record<string, number>, File = 'assets/Sea.mp4') => { const { values, problems } = evaluateFrame(project({ f: n('video-file', { set: { File } }), i: n('film-info') }, 'f.Film > i.Film'), registry, visit(), startFrame(), { t: 1, orders: [], pucks: [], touches: [], ...(films && { films }) }); assert.deepEqual(problems, []); return values['0/i']!.Length; };
  assert.deepEqual([at({ 'assets/sea.mp4': 8033.4 }), at({}), at(), at({ 'assets/sea.mp4': 5 }, 'constructor')], [8.0334, 0, 0, 0]);
});
