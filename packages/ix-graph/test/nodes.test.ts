// Each node of the library, and the frame rate rule of build.md §5.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LIBRARY, libraryPins } from '@artlux/ix-contracts';
import type { FrameIn, Order, PuckPose, Registry, Value } from '@artlux/ix-contracts';
import { evaluateFrame, registry, startFrame } from '../src/index.ts';
import { chan, cuts, event, n, near, part, pin, play, project, random, rate, run, visit } from './help.ts';

const one = (use: string, more = {}) => project({ a: n(use, more) });
const film = (n: number, file: string, time: number, playing = true, player = `0/tl/${n}`) => ({ kind: 'film', player, file, time, playing });
const tl = (a: Value, b: Value, length = 1000) => project({ a: n('video-file', { set: { File: a } }), b: n('video-file', { set: { File: b } }), tl: n('timeline', { set: { Length: length } }), go: n('button') }, 'a.Film > tl.Film 1; b.Film > tl.Film 2; go.Pressed > tl.Start');
const start = (t: number) => event(t, 0, 'tl', 'Start');

test('the library: one definition for each entry, and the same pins and texts', () => {
  assert.deepEqual(Object.keys(registry).sort(), Object.keys(LIBRARY).sort());
  for (const [use, l] of Object.entries(LIBRARY)) { const d = registry[use]!; assert.equal(d.use, use); for (const k of ['name', 'category', 'about', 'tags', 'in', 'out', 'set'] as const) assert.equal(d[k], l[k]); }
});
test('every node works with nothing connected', () => {
  for (const use of Object.keys(LIBRARY)) { const r = play(project({ a: { use, at: [0, 0] } }), visit(), [10, 20], { orders: [event(5, 0, 'a', 'Start')] }); assert.deepEqual(r.problems.filter(p => !/nobody has said what time/.test(p.text)), [], use); }
});
test('VideoFile names its film', () => assert.equal(play(one('video-file', { set: { File: 'assets/a.mp4' } }), visit(), [1]).last.values['0/a']!.Film, 'assets/a.mp4'));
test('* is A times B, with 1 for what is missing', () => {
  assert.equal(play(one('multiply', { in: { A: { value: 3 }, B: { value: 4 } } }), visit(), [1]).last.values['0/a']!.Result, 12);
  assert.equal(play(one('multiply', { in: { A: { value: 3 } } }), visit(), [1]).last.values['0/a']!.Result, 3);
});
const mapped = (Mode: string, x: number, a = 0, b = 1, c = 0, d = 1) => { const r = play(one('map-range', { set: { Mode }, in: { Input: { value: x }, 'In Min': { value: a }, 'In Max': { value: b }, 'Out Min': { value: c }, 'Out Max': { value: d } } }), visit(), [1]); assert.deepEqual(r.problems, []); return r.last.values['0/a']!.Output as number; };
test('Map (Range): the four modes', () => {
  const xs = [-90, 0, 90, 360, 450, 720, 810];
  for (const [mode, want] of [['Clamp', [0, 0, 2.5, 10, 10, 10, 10]], ['Float', [-2.5, 0, 2.5, 10, 12.5, 20, 22.5]], ['Wrap', [7.5, 0, 2.5, 0, 2.5, 0, 2.5]], ['Mirror', [2.5, 0, 2.5, 10, 7.5, 0, 2.5]], ['a newer word', [0, 0, 2.5, 10, 10, 10, 10]]] as const)
    assert.deepEqual(xs.map(x => mapped(mode, x, 0, 360, 0, 10)), want, mode);
  assert.equal(play(one('map-range', { in: { Input: { value: 7 } } }), visit(), [1]).last.values['0/a']!.Output, 1, 'Clamp when nothing is chosen');
});
test('Map (Range): either range may go down, an empty one gives Out Min', () => {
  for (const mode of ['Clamp', 'Float', 'Wrap', 'Mirror']) {
    near(mapped(mode, 0.25, 0, 1, 10, 0), 7.5); near(mapped(mode, 0.25, 1, 0, 0, 10), 7.5); near(mapped(mode, 0.25, 1, 0, 10, 0), 2.5);
    for (const x of [-1, 5, 9]) assert.equal(mapped(mode, x, 5, 5, 3, 4), 3, mode);
  }
  assert.equal(mapped('Clamp', 1e300, 0, 5e-324, 3, 4), 4, 'further than numbers go is still the end');
});
test('Map (Range): exact at both ends, never outside, with any numbers', () => {
  const rnd = random(5), any = () => (rnd() - 0.5) * 10 ** Math.floor(rnd() * 7 - 3);
  for (let k = 0; k < 400; k++) {
    const [a, b, c, d] = [any(), any(), any(), any()] as [number, number, number, number], x = any() * 50;
    for (const mode of ['Clamp', 'Float', 'Mirror']) { assert.equal(mapped(mode, a, a, b, c, d), c); assert.equal(mapped(mode, b, a, b, c, d), d, mode); }
    assert.equal(mapped('Wrap', a, a, b, c, d), c); assert.equal(mapped('Wrap', b, a, b, c, d), c);
    for (const mode of ['Clamp', 'Wrap', 'Mirror']) { const y = mapped(mode, x, a, b, c, d); assert.ok(y >= Math.min(c, d) && y <= Math.max(c, d), `${mode} ${y}`); }
  }
  assert.equal(mapped('Wrap', -1e-20), 0, 'just below the start is not the end');
});
test('HourToValue: 0 at midnight, 1 at noon, smooth, limited to the day', () => {
  for (const [h, v] of [[0, 0], [6, 0.5], [12, 1], [18, 0.5], [24, 0], [3, (1 - Math.SQRT1_2) / 2], [-5, 0], [30, 0]]) near(play(one('hour-to-value', { in: { Hour: { value: h } } }), visit(), [1]).last.values['0/a']!.Value, v!, 1e-12);
});
test('Switch sends to one side only, right from 0.5', () => {
  const p = (which: number) => project({ i: n('timeline', { in: { 'Film 1': { value: 'f' } } }), s: n('switch', { in: { Which: { value: which } } }) }, 'i.Picture > s.In');
  for (const w of [0, 0.49, 0.5, 1]) { const v = play(p(w), visit(), [100], { orders: [event(0, 0, 'i', 'Start')] }).last.values['0/s']!; assert.equal(v.Left === null, w >= 0.5); assert.equal(v.Right === null, w < 0.5); }
});
test('Dial reads its channel, of its own puck when it is one; what stands on a page gives its inputs, for whoever draws it', () => {
  const p = project({ puck: n('puck:m'), d: n('dial', { set: { Channel: 'h' } }), b: n('button') }, '', { channels: { h: chan({ start: 7 }), z: chan({ of: 'puck', start: 2 }) }, pucks: { m: part('m', [], [], { z: n('dial', { set: { Channel: 'z' } }) }) } });
  const v = visit([run(1, 'puck:m', 'puck', { puck: 1 }), run(2, 'puck:m', 'puck', { puck: 2 })], { channels: { h: 9 }, pucks: { 1: { here: true, run: 1, channels: { z: 5 } }, 2: { here: true, run: 2, channels: {} } } });
  const r = play(p, v, [1]).last;
  assert.deepEqual([r.values['0/d']!.Value, r.values['1/z']!.Value, r.values['2/z']!.Value, r.values['0/b']], [9, 5, 2, { Lit: false, Text: '', Show: true, Enabled: true }]);
  assert.equal(play(p, visit(), [1]).last.values['0/d']!.Value, 7, 'the first value while nobody wrote');
  assert.match(play(one('dial', { set: { Channel: 'gone' } }), visit(), [1]).problems[0]!.text, /gone/);
});
test('PuckPage describes the page of its run', () => assert.deepEqual(play(one('puck-page', { in: { Page: { value: 'Menu' } } }), visit(), [1]).last.values['0/a']!['Puck UI'], { kind: 'page', run: 0, page: 'Menu' }));
test('Button: an empty Text that comes over a wire hides it; without a wire it has the name of the node', () => {
  const shown = (w: string, Text: string, more = {}) => { const v = play(project({ i: n('block:w', { in: { Text: { value: Text } } }) }, '', { blocks: { w: part('w', [pin('Text', 'text')], [], { b: n('button', { in: more }) }, w) } }), visit([run(1, 'block:w', 'i')]), [1, 2]).last.values['1/b']!; return [v.Text, v.Show]; };
  const wire = 'in.Text > b.Text';
  assert.deepEqual([shown(wire, 'Film'), shown(wire, ''), shown('', ''), shown('in.Gone > b.Text', '')], [['Film', true], ['', false], ['', true], ['', true]]);
  assert.deepEqual(shown(wire, 'Film', { Show: { value: false } }), ['Film', false], 'Show off still counts');
});
test('Dial: an empty Text that comes over a wire leaves only the number; without a wire it has the name of the node', () => {
  const shown = (w: string, Text: string, more = {}) => { const v = play(project({ u: n('puck:m', { in: { Text: { value: Text } } }) }, '', { pucks: { m: part('m', [pin('Text', 'text')], [], { d: n('dial', { in: more }) }, w) } }), visit([run(1, 'puck:m', 'u', { puck: 1 })], { pucks: { 1: { here: true, run: 1, channels: {} } } }), [1, 2]).last.values['1/d']!; return [v.Show, v['Show Text']]; };
  assert.deepEqual([shown('in.Text > d.Text', 'Year'), shown('in.Text > d.Text', ''), shown('', ''), shown('in.Text > d.Text', 'Year', { 'Show Text': { value: false } })], [[true, true], [true, false], [true, true], [true, false]]);
});
test('PuckPage finds its page: the exact name, else without the number at its end, else the page Otherwise', () => {
  const on = (page: string) => n('button', { set: { 'On Page': page } }), nodes = { a: on('Film'), b: on('Quiz'), c: on('Film 3'), every: on(''), own: n('automata', { machine: { first: 'x', states: { x: { name: 'Film 4', at: [0, 0] } }, arrows: [] } }) };
  const shown = (Page: string, Otherwise = '') => (play(project({ puck: n('puck:m') }, '', { pucks: { m: part('m', [], [], { ...nodes, pg: n('puck-page', { in: { Page: { value: Page } }, set: { Otherwise } }) }) } }), visit([run(1, 'puck:m', 'puck', { puck: 1 })], { pucks: { 1: { here: true, run: 1, channels: {} } } }), [1]).last.values['1/pg']!['Puck UI'] as { page: string }).page;
  assert.deepEqual(['Film', 'Film 2', 'Film 12', 'Quiz2', 'Film 2 2'].map(p => shown(p)), ['Film', 'Film', 'Film', 'Quiz', 'Film']);
  assert.deepEqual(['Film 3', 'Film 3 2', 'Film 4'].map(p => shown(p, 'Quiz')), ['Film 3', 'Film 3', 'Film 4'], 'the exact name wins; a state of its own Automata is a page, also an empty one');
  assert.deepEqual([shown('Talk 2'), shown('Talk 2', 'Quiz'), shown('7', 'Quiz')], ['Talk 2', 'Quiz', 'Quiz']);
  assert.equal(shown('', 'Quiz'), '', 'no name yet: only what stands on every page');
});
test('Table, Screen, LEDStrip: values holds their inputs', () => {
  const p = project({ k: n('multiply', { in: { A: { value: 0.25 } } }), s: n('led-strip'), t: n('table'), w: n('screen') }, 'k.Result > s.Colour');
  const v = play(p, visit(), [1]).last.values;
  assert.deepEqual([v['0/s'], v['0/t'], v['0/w']], [{ Colour: { r: 0.25, g: 0.25, b: 0.25 }, Picture: null }, { Background: null, '3D Scene': null, 'Puck UI': [] }, { Picture: null }]);
});

test('LFO: starts at 0.5, rises, one wave per second', () => {
  const r = play(one('lfo'), visit(), [0, 125, 250, 500, 750, 1000]).of('0/a', 'Wave');
  [0.5, 0.5 + Math.SQRT1_2 / 2, 1, 0.5, 0, 0.5].forEach((v, i) => near(r[i], v, 1e-9));
});
test('LFO: Phase goes round evenly, from 0, also when Speed changes', () => {
  assert.deepEqual(play(one('lfo'), visit(), [0, 125, 250, 500, 875, 1000, 1250]).of('0/a', 'Phase'), [0, 0.125, 0.25, 0.5, 0.875, 0, 0.25]);
  const p = project({ a: n('lfo', { in: { Speed: { channel: 's' } } }) }, '', { channels: { s: chan() } }), times = rate(1000, 3000);
  const f = play(p, t => visit([], { channels: { s: t < 1777 ? 0.5 : t < 2500 ? 3 : 0 } }), times).of('0/a', 'Phase') as number[];
  for (let i = 1; i < f.length; i++) { const step = (f[i]! - f[i - 1]! + 1) % 1; assert.ok(f[i]! >= 0 && f[i]! < 1 && step < 0.0031, `jump at ${times[i]}`); }
  assert.equal(f.at(-1), f.at(-100), 'speed 0 stands still');
});
test('LFO: a change of speed never makes it jump', () => {
  const p = project({ a: n('lfo', { in: { Speed: { channel: 's' } } }) }, '', { channels: { s: chan() } }), times = rate(1000, 3000);
  const w = play(p, t => visit([], { channels: { s: t < 1777 ? 0.5 : 3 } }), times).of('0/a', 'Wave') as number[];
  for (let i = 1; i < w.length; i++) assert.ok(Math.abs(w[i]! - w[i - 1]!) < 0.0125, `jump at ${times[i]}`);
});
test('Damper: starts on its first input, 90 % after Time, follows at once when Time is 0', () => {
  const p = (time: number) => project({ a: n('damper', { in: { Input: { channel: 's' }, Time: { value: time } } }) }, '', { channels: { s: chan() } });
  const v = (t: number) => visit([], { channels: { s: t <= 1000 ? 2 : 12 } });
  const r = play(p(0.5), v, [1000, 1000.001, 1500.001]).of('0/a', 'Output');
  near(r[0], 2, 0); near(r[2], 11, 1e-3);
  assert.deepEqual(play(p(0), v, [1000, 1000, 1001]).of('0/a', 'Output'), [2, 2, 12]);
});
test('Damper is the exact solution for a straight input, in one step or in many', () => {
  const p = project({ a: n('damper', { in: { Input: { channel: 's' }, Time: { value: 0.7 } } }) }, '', { channels: { s: chan() } }), v = (t: number) => visit([], { channels: { s: t / 100 } });
  const k = Math.LN10 / 0.7, exact = 20 - 10 / k + 10 / k * Math.exp(-k * 2);   // from t = 0, y = u = 0, 10 per second, after 2 s
  for (const times of [[0, 2000], [0, ...rate(60, 2000)], [0, ...cuts(random(3), 50, 2000)]]) near(play(p, v, times).last.values['0/a']!.Output, exact, 1e-9);
});
test('FrameDelay gives the value of the frame before', () => {
  const p = project({ d: n('framedelay', { in: { Input: { channel: 's' } } }) }, '', { channels: { s: chan() } });
  assert.deepEqual(play(p, t => visit([], { channels: { s: t } }), [1, 2, 3, 4]).of('0/d', 'Output'), [0, 1, 2, 3]);
});

test('Timeline: nothing before Start, then film 1, film 2, and the last picture stays', () => {
  const r = play(tl('x', 'y'), visit(), [50, 100, 599, 600, 1099, 1100, 5000], { orders: [start(100)] });
  assert.deepEqual(r.of('0/tl', 'Picture'), [null, film(1, 'x', 0), film(1, 'x', 499), film(2, 'y', 0), film(2, 'y', 499), film(2, 'y', 500, false), film(2, 'y', 500, false)]);
  assert.deepEqual(r.of('0/tl', 'Position'), [0, 0, 0.499, 0.5, 0.999, 1, 1]);
  assert.deepEqual(r.fired, [{ t: 1100, run: 0, node: 'tl', pin: 'Finished' }]);
});
test('Timeline: without a wire on Start it goes with its block, from the exact start of the run, at any frame rate', () => {
  const b = part('b', [], [pin('P', 'picture')], { tl: n('timeline', { in: { 'Film 1': { value: 'f' } }, set: { Length: 500 } }) }, 'tl.Picture > out.P'), p = project({ x: n('block:b') }, '', { blocks: { b } });
  for (const times of [[130, 700], [101, 350, 600, 601], [100, 1000]]) assert.deepEqual(play(p, visit([run(1, 'block:b', 'x', { since: 100 })]), times).fired, [{ t: 600, run: 1, node: 'tl', pin: 'Finished' }], String(times));
  const r = play(p, visit([run(1, 'block:b', 'x', { since: 100 })]), [150, 400], { orders: [event(300, 1, 'tl', 'Start')] });
  assert.deepEqual(r.of('1/tl', 'Position'), [0.05, 0.1], 'a Start all the same plays from the beginning');
});
test('Timeline: added while its run goes on, it starts now', () => {
  const s = play(project({ f: n('lfo') }), visit(), [5000]).last.state, p = project({ f: n('lfo'), tl: n('timeline', { in: { 'Film 1': { value: 'f' } } }) }), f = { orders: [], pucks: [], touches: [] };
  const a = evaluateFrame(p, registry, visit(), s, { t: 5016, ...f }), b = evaluateFrame(p, registry, visit(), a.state, { t: 5116, ...f });
  near(a.values['0/tl']!.Position, 0); near(b.values['0/tl']!.Position, 0.1);
});
test('Timeline: one film alone has the whole Length and keeps its number; without a film it still ends', () => {
  assert.deepEqual(play(tl('x', null), visit(), [700], { orders: [start(0)] }).last.values['0/tl']!.Picture, film(1, 'x', 700));
  assert.deepEqual(play(tl(null, 'y'), visit(), [700], { orders: [start(0)] }).last.values['0/tl']!.Picture, film(2, 'y', 700));
  const r = play(tl(null, null), visit(), [700, 1200], { orders: [start(0)] });
  assert.deepEqual([r.last.values['0/tl']!.Picture, r.fired.length], [null, 1]);
});
test('Timeline: the player names the run, so two runs are two players', () => {
  const p = project({ x: n('block:b'), y: n('block:b') }, '', { blocks: { b: part('b', [], [], { tl: n('timeline', { in: { 'Film 1': { value: 'f' } } }) }) } });
  const r = play(p, visit([run(3, 'block:b', 'x'), run(4, 'block:b', 'y')]), [10], { orders: [event(0, 3, 'tl', 'Start'), event(4, 4, 'tl', 'Start')] }).last.values;
  assert.deepEqual([r['3/tl']!.Picture, r['4/tl']!.Picture], [film(1, 'f', 10, true, '3/tl/1'), film(1, 'f', 6, true, '4/tl/1')]);
});
test('Timeline: a player is the same through a Switch', () => {
  const p = project({ tl: n('timeline', { in: { 'Film 1': { value: 'f' } } }), s: n('switch', { in: { Which: { channel: 'c' } } }) }, 'tl.Picture > s.In', { channels: { c: chan() } });
  const r = play(p, t => visit([], { channels: { c: t > 50 ? 1 : 0 } }), [40, 80], { orders: [start(0)] });
  assert.deepEqual([r.frames[0]!.values['0/s']!.Left, r.last.values['0/s']!.Right], [film(1, 'f', 40), film(1, 'f', 80)]);
});
test('Timeline: Start and end in the middle of a frame, restarts, several in one frame', () => {
  const fired = (orders: Order[], times: number[]) => play(tl('x', 'y'), visit(), times, { orders }).fired.map(f => f.t);
  assert.deepEqual(fired([start(33.25)], [100, 5000]), [1033.25]);
  assert.deepEqual(fired([start(100), start(600)], [5000]), [1600], 'a restart before the end: one end');
  assert.deepEqual(fired([start(100), start(1100)], [5000]), [1100, 2100], 'at the end: it did end');
  assert.deepEqual(fired([start(600), start(100)], [5000]), [1600], 'oldest first');
  assert.deepEqual(play(tl('x', 'y'), visit(), [700], { orders: [start(100), start(650)] }).last.values['0/tl']!.Picture, film(1, 'x', 50));
});
test('Timeline: Length changed in the middle goes on from the same start', () => {
  const go = (lengths: [number, number][]) => { let state = startFrame(); return lengths.map(([t, L], i) => { const r = evaluateFrame(tl('x', 'y', L), registry, visit(), state, { t, orders: i ? [] : [start(0)], pucks: [], touches: [] }); state = r.state; return [(r.values['0/tl']!.Picture as { time: number }).time, r.values['0/tl']!.Position, ...r.inputs.map(x => x.t)]; }); };
  assert.deepEqual(go([[600, 1000], [700, 2000], [2100, 2000]]), [[100, 0.6], [700, 0.7], [1000, 2, 2000]], 'longer');
  assert.deepEqual(go([[600, 1000], [700, 400], [800, 400]]), [[100, 0.6], [200, 0.4, 700], [200, 0.4]], 'already passed: once, now');
  assert.deepEqual(go([[600, 1000], [700, 650]]), [[100, 0.6], [325, 0.65, 650]], 'passed since the last frame: at its moment');
  assert.deepEqual(go([[1200, 1000], [1300, 3000]]), [[500, 1, 1000], [1500, 3]], 'it had ended: the last picture stays, no second end');
});
test('Timeline: an order that comes one frame late still counts from its time', () => {
  const orders = [start(90)];
  const r = play(tl('x', 'y'), visit(), [100, 200], { orders: [] }), s = r.frames[0]!.state;
  assert.equal(s.t, 100);
  const all = play(tl('x', 'y'), visit(), [100, 1200], { orders: [{ ...orders[0]!, t: 90 }] });
  assert.deepEqual(all.fired.map(f => f.t), [1090]);
});

const now = (use: string, more: object, pin: string, t = 1) => { const r = play(one(use, more), visit(), [t]); assert.deepEqual(r.problems, [], use); return r.last.values['0/a']![pin]!; };
const vals = (o: Record<string, Value>) => ({ in: Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }])) });
test('+, - and /; by 0 the last good result stays and the node says so', () => {
  assert.deepEqual(['add', 'subtract', 'divide'].map(u => now(u, vals({ A: 6, B: 4 }), 'Result')), [10, 2, 1.5]);
  assert.deepEqual(['add', 'subtract', 'divide'].map(u => now(u, {}, 'Result')), [0, 0, 1]);
  const p = project({ a: n('divide', { in: { A: { value: 6 }, B: { channel: 'c' } } }) }, '', { channels: { c: chan() } });
  const r = play(p, t => visit([], { channels: { c: t === 2 ? 0 : 3 } }), [1, 2, 3]);
  assert.deepEqual([r.of('0/a', 'Result'), r.frames.map(f => f.problems.length)], [[2, 2, 2], [0, 1, 0]]); assert.match(r.problems[0]!.text, /B is 0$/);
  assert.deepEqual(play(p, visit([], { channels: { c: 0 } }), [1]).of('0/a', 'Result'), [1], 'never a good one yet');
});

// ---- places
const M = (use: string, o: Record<string, Value> = {}, w = '', more = {}) => { const r = play(project({ a: n(use, vals(o)), ...more }, w), visit(), [1]); assert.deepEqual(r.problems, []); return (r.last.values['0/a']!.Transform as { m: number[] }).m; };
const put = (m: number[], x: number, y: number, z: number) => [0, 1, 2].map(r => { const v = m[r]! * x + m[r + 4]! * y + m[r + 8]! * z + m[r + 12]!; return Math.round(v * 1e6) / 1e6 + 0; });
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
test('Transform (SRT): nothing connected leaves everything where it is', () => { assert.deepEqual(M('transform-2d'), ID); assert.deepEqual(M('transform-3d'), ID); });
test('Transform (SRT) 2D: scale, turn as a puck turns, move; exact at quarter turns', () => {
  // Clockwise on the table: what points right (x) points down the table (z) after a quarter.
  assert.deepEqual(M('transform-2d', { Rotation: 90 }), [0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1]);
  assert.deepEqual(M('transform-2d', { Rotation: -270 }), M('transform-2d', { Rotation: 90 })); assert.deepEqual(M('transform-2d', { Rotation: 3690 }), M('transform-2d', { Rotation: 90 }));
  const m = M('transform-2d', { 'Scale X': 2, 'Scale Y': 3, Rotation: 90, 'Translate X': 100, 'Translate Y': 200, At: { x: 5, y: 7 } });
  assert.deepEqual([put(m, 10, 4, 0), put(m, 0, 4, 10)], [[105, 4, 227], [75, 4, 207]]);
});
test('Transform (SRT) 3D: each angle is clockwise from the end of its axis; Z, then X, then Y', () => {
  const t = (o: Record<string, Value>, x: number, y: number, z: number) => put(M('transform-3d', o), x, y, z);
  assert.deepEqual([t({ 'Rotate X': 90 }, 0, 1, 0), t({ 'Rotate Y': 90 }, 0, 0, 1), t({ 'Rotate Z': 90 }, 1, 0, 0)], [[0, 0, -1], [-1, 0, 0], [0, -1, 0]]);
  assert.deepEqual(t({ 'Rotate X': 90, 'Rotate Y': 90, 'Rotate Z': 90 }, 1, 0, 0), [-1, 0, 0], 'x to -y, to z, to -x');
  assert.deepEqual(t({ 'Scale X': 2, 'Scale Y': 3, 'Scale Z': 4, 'Translate X': 10, 'Translate Y': 20, 'Translate Z': 30, At: { x: 1, y: 2 } }, 1, 1, 1), [13, 23, 36]);
  assert.deepEqual(M('transform-3d', { 'Rotate Y': 37, 'Scale X': 2, 'Scale Z': 3 }), M('transform-2d', { Rotation: 37, 'Scale X': 2, 'Scale Y': 3 }), '2D is the same thing lying on the table');
  // Written by three.js r184: Matrix4.compose(position, Euler(-20°, -30°, -40°, 'YXZ'), scale).
  [1.1069815859449228, -1.2080455471101073, 1.1468294225761322, 0, 2.0630151430233354, 2.1595389311788624, 0.28347861361884436, 0, -1.879385241571816, 1.3680805733026749, 3.2551907253974948, 0, 5, 6, 7, 1].forEach((v, i) => near(M('transform-3d', { 'Rotate X': 20, 'Rotate Y': 30, 'Rotate Z': 40, 'Scale X': 2, 'Scale Y': 3, 'Scale Z': 4, 'Translate X': 5, 'Translate Y': 6, 'Translate Z': 7 })[i], v, 1e-12));
});
test('a transform is 16 numbers, or nobody gets it', () => {
  const give = (m: unknown) => play(one('t'), visit(), [1], { reg: { 'artlux/t@1': { use: 'artlux/t@1', name: 'T', category: 'x', about: '', tags: [], in: [], out: [{ name: 'Transform', kind: 'transform', value: null }], update: () => ({ out: { Transform: { kind: 'transform', m } as never } }) } } satisfies Registry }).problems.length;
  assert.deepEqual([ID, ID.slice(1), [...ID, 0], ID.map(String), null].map(give), [0, 1, 1, 1, 1]);
});
test('Transform In carries: the thing keeps its place on what comes before', () => {
  const m = M('transform-2d', { 'Translate X': 10 }, 'puck.Transform > a.Transform In', { puck: n('transform-2d', vals({ Rotation: 90, At: { x: 100, y: 50 } })) });
  assert.deepEqual(put(m, 0, 0, 0), [100, 0, 60], '10 mm to the right of the puck, which now looks down');
});
test('Transform (SRT): a scale of 0 is a millionth, so it can always be undone', () => {
  const m = M('transform-2d', { 'Scale X': 0, 'Scale Y': -1e-9 }); assert.deepEqual([m[0], m[5], m[10]], [1e-6, 1, -1e-6]);
  assert.deepEqual(M('transform-2d', { 'Scale X': -2 })[0], -2);
});

// ---- 3D
const pins = JSON.stringify({ inputs: [{ name: 'Hour', kind: 'number', value: 12, min: 0, max: 24 }, { name: 'Which', kind: 'choice', choices: ['a', 'b'] }], events: ['Tapped'] });
test('Layer: a scene by its name, the pins of the scene, its events as those of a button', () => {
  const p = project({ f: n('scene-file', { set: { File: 'assets/scenes/stones' } }), a: n('layer', { set: { Pins: pins } }), l: n('lfo') }, 'f.Scene > a.Scene; l.Wave > a.Hour'), r = play(p, visit(), [1]);
  assert.deepEqual(r.problems, []); assert.deepEqual(r.last.values['0/a'], { Scene: 'assets/scenes/stones', Transform: null, Hour: r.last.values['0/l']!.Wave, Which: 'a', '3D Scene': { kind: 'scene', run: 0, node: 'a' } }, 'whoever draws it reads its inputs here');
  const l = libraryPins('artlux/layer@1', { Pins: pins })!; assert.deepEqual(l.in.map(x => [x.name, x.value]), [['Scene', null], ['Transform', null], ['Hour', 12], ['Which', 'a']]); assert.deepEqual(l.out.map(x => x.name), ['3D Scene', 'Tapped']);
  assert.equal(now('layer', { set: { Pins: pins } }, '3D Scene'), null, 'no scene, no picture'); assert.equal(now('scene-file', { set: { File: '' } }, 'Scene'), null);
});
test('Layer: a broken text is said, and only the fixed pins are there', () => {
  const bad: [string, RegExp][] = [['{', /not JSON/], ['[]', /must be/], ['{"inputs":3}', /lists/], ['{"inputs":[{"kind":"number"}]}', /no name/], ['{"inputs":[{"name":"Scene","kind":"text"}]}', /"Scene"/], ['{"inputs":[{"name":"Transform","kind":"text"}]}', /"Transform"/],
    ['{"inputs":[{"name":"A","kind":"text"},{"name":"A","kind":"text"}]}', /"A" is there twice/], ['{"inputs":[{"name":"A","kind":"entity"}]}', /kind of "A"/], ['{"inputs":[{"name":"A","kind":"choice"}]}', /choices/], ['{"inputs":[{"name":"A","kind":"number","value":"x"}]}', /value of "A"/],
    ['{"inputs":[{"name":"A","kind":"number","min":2,"max":1}]}', /limits/], ['{"events":["3D Scene"]}', /"3D Scene"/], ['{"events":["T","T"]}', /"T"/], ['{"inputs":[{"name":"B","kind":"text"}],"events":[""]}', /event has no name/]];
  for (const [Pins, want] of bad) {
    const l = libraryPins('artlux/layer@1', { Pins })!; assert.deepEqual([l.in.length, l.out.length], [2, 1], Pins);
    const r = play(one('layer', { set: { Pins }, in: { Scene: { value: 'assets/s' } } }), visit(), [1, 2]); assert.ok(r.last.values['0/a']!['3D Scene'], 'the scene is still there'); assert.equal(r.problems.length, 2, Pins); assert.match(r.problems[0]!.text, want);
  }
});
test('Layer: each input as the scene wrote it: kind, limits, unit, words; a value is inside the limits, and without one it is the empty one', () => {
  const colour = { r: 1, g: 0.5, b: 0 }, pin = (i: object) => { const l = libraryPins('artlux/layer@1', { Pins: JSON.stringify({ inputs: [i] }) })!; return l.in[2] ?? null; };
  assert.deepEqual(pin({ name: 'A', kind: 'number', value: 3, min: 1, max: 5, unit: 'mm' }), { name: 'A', kind: 'number', value: 3, min: 1, max: 5, unit: 'mm' });
  assert.deepEqual([{}, { value: 50 }, { value: -2 }, { max: -3, min: -9 }].map(more => pin({ name: 'A', kind: 'number', min: 1, max: 12, ...more })!.value), [1, 12, 1, -3]); assert.deepEqual([pin({ name: 'A', kind: 'number', max: -1 }), pin({ name: 'A', kind: 'number', value: 7 })].map(x => x!.value), [-1, 7]);
  assert.deepEqual(['switch', 'text', 'colour', 'point', 'list'].map(kind => pin({ name: 'A', kind })!.value), [false, '', { r: 0, g: 0, b: 0 }, { x: 0, y: 0 }, []]);
  for (const [kind, value] of [['switch', true], ['text', 'x'], ['colour', colour], ['point', { x: 1, y: 2 }], ['list', [1, 2]]] as const) assert.deepEqual(pin({ name: 'A', kind, value }), { name: 'A', kind, value });
  assert.deepEqual(pin({ name: 'A', kind: 'choice', choices: ['a', 'b'], value: 'b' }), { name: 'A', kind: 'choice', value: 'b', choices: ['a', 'b'] });
  for (const i of [{ kind: 'choice', choices: ['a'], value: 'b' }, { kind: 'choice', choices: [1] }, { kind: 'number', min: 'x' }, { kind: 'number', max: 'x' }, { kind: 'number', value: true }, { kind: 'switch', value: 1 }, { kind: 'text', value: 1 }, { kind: 'colour', value: { r: 1, g: 1 } }, { kind: 'point', value: { x: 1 } }, { kind: 'point', value: 3 }, { kind: 'list', value: 3 }]) assert.equal(pin({ name: 'A', ...i }), null, JSON.stringify(i));
  assert.equal(pin({ name: '3D Scene', kind: 'text' }), null, 'the name of an output: whoever draws would read it');
  // What the author gives a pin reaches the scene.
  const at = play(one('layer', { set: { Pins: '{"inputs":[{"name":"P","kind":"point"},{"name":"L","kind":"list"},{"name":"C","kind":"colour"}]}' }, in: { P: { value: { x: 1, y: 2 } }, L: { value: [1, 2] }, C: { value: colour } } }), visit(), [1]);
  assert.deepEqual([at.problems, at.last.values['0/a']], [[], { Scene: null, Transform: null, P: { x: 1, y: 2 }, L: [1, 2], C: colour, '3D Scene': null }]);
});
test('ImageFile and Fill are pictures; no file, no picture', () => {
  assert.deepEqual(now('image-file', { set: { File: 'assets/a.jpg' } }, 'Picture'), { kind: 'image', file: 'assets/a.jpg' }); assert.equal(now('image-file', {}, 'Picture'), null);
  assert.deepEqual(now('fill', vals({ Colour: { r: 1, g: 0.5, b: 0 } }), 'Picture'), { kind: 'fill', colour: { r: 1, g: 0.5, b: 0 } }); assert.deepEqual(now('fill', {}, 'Picture'), { kind: 'fill', colour: { r: 0, g: 0, b: 0 } });
});
test('ValueToColour: from the first to the last, stops at the ends, or goes round', () => {
  const c = (Value: number, set: Record<string, Value>) => { const v = now('value-to-colour', { ...vals({ Value }), set: { 'Colour 1': { r: 1, g: 0, b: 0 }, 'Colour 2': { r: 0, g: 1, b: 0 }, 'Colour 3': { r: 0, g: 0, b: 1 }, ...set } }, 'Colour') as { r: number; g: number; b: number }; return [v.r, v.g, v.b].map(x => Math.round(x * 1000) / 1000); };
  assert.deepEqual([-1, 0, 0.25, 0.5, 1, 7].map(v => c(v, { Colours: 3 })), [[1, 0, 0], [1, 0, 0], [0.5, 0.5, 0], [0, 1, 0], [0, 0, 1], [0, 0, 1]]);
  assert.deepEqual([0, 1 / 3, 2 / 3, 5 / 6, 1, 1.5, -1 / 6].map(v => c(v, { Colours: 3, Loop: true })), [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.5, 0, 0.5], [1, 0, 0], [0, 0.5, 0.5], [0.5, 0, 0.5]]);
  assert.deepEqual([c(0.75, { Colours: 3.4 }), c(1, { Colours: 2.6 }), c(0.5, { Colours: 2.6 })], [[0, 0.5, 0.5], [0, 0, 1], [0, 1, 0]], 'a number of colours is a whole one');
  assert.deepEqual([c(1, {}), c(1, { Colours: 9 }), c(0.5, { Colours: 2 })], [[0, 1, 0], [1, 1, 1], [0.5, 0.5, 0]]);
});

// ---- time
const follow = (use: string, pin: string, more: { set?: Record<string, Value>; in?: Record<string, { value: Value }> } = {}, kind: 'number' | 'text' = 'number') => project({ a: n(use, { ...more, in: { ...more.in, [pin]: { channel: 'c' } } }) }, '', { channels: { c: chan({ kind, start: kind === 'text' ? '' : 0 }) } });
const c = (v: Value) => visit([], { channels: { c: v } });
test('Threshold: fires at the exact moment between two images, however the time is cut', () => {
  const p = follow('threshold', 'Value', { in: { Limit: { value: 10 }, Margin: { value: 4 } } }), wave = (t: number) => c(t <= 1000 ? t / 50 : 20 - (t - 1000) / 50);   // up to 20 at 1 s, 0 at 2 s
  for (const times of [[1, 1000, 2000], [1, 501, 1000, 1699, 1701, 2000], [1, ...rate(60, 1000), ...rate(144, 1000).map(t => t + 1000)]]) {
    const r = play(p, wave, times); assert.deepEqual(r.fired.map(f => [f.pin, Math.round(f.t * 1e6) / 1e6]), [['Goes Above', 500], ['Goes Below', 1700]], String(times.length)); assert.equal(r.last.values['0/a']!.Above, false);
  }
});
test('Threshold: nothing at the start, no flicker inside the margin, the limit itself is not above', () => {
  const list = [12, 9, 7, 6, 10, 11, 9], r = play(follow('threshold', 'Value', { in: { Limit: { value: 10 }, Margin: { value: 4 } } }), t => c(list[t - 1]!), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(r.of('0/a', 'Above'), [true, true, true, false, false, true, true]); assert.deepEqual(r.fired.map(f => [f.pin, f.t]), [['Goes Below', 4], ['Goes Above', 5]]);
  const z = play(follow('threshold', 'Value', { in: { Limit: { value: 10 } } }), t => c(t === 2 ? 11 : 10), [1, 2, 3]); assert.deepEqual(z.of('0/a', 'Above'), [false, true, false]);
});
test('Animator: go, go and come back, repeat; Finished at its exact time', () => {
  const p = (Mode: string) => project({ a: n('animator', { set: { Seconds: 0.4, Mode } }), g: n('button') }, 'g.Pressed > a.Play'), at = [50, 100, 200, 300, 400, 500, 700], o = { orders: [event(100, 0, 'a', 'Play')] };
  const go = (mode: string) => { const r = play(p(mode), visit(), at, o); return [r.of('0/a', 'Value').map(v => Math.round(v as number * 1e6) / 1e6), r.fired.map(f => [f.pin, f.t])]; };
  assert.deepEqual(go('Go'), [[0, 0, 0.25, 0.5, 0.75, 1, 1], [['Finished', 500]]]); assert.deepEqual(go('?'), go('Go'));
  assert.deepEqual(go('Go and come back'), [[0, 0, 0.5, 1, 0.5, 0, 0], [['Finished', 500]]]);
  assert.deepEqual(go('Repeat'), [[0, 0, 0.25, 0.5, 0.75, 0, 0.5], []]);
  assert.deepEqual(play(p('Go'), visit(), [2000], { orders: [event(100, 0, 'a', 'Play'), event(300, 0, 'a', 'Play'), event(900, 0, 'a', 'Play')] }).fired.map(f => f.t), [700, 1300], 'played again before the end: one end');
  assert.deepEqual(play(one('animator', { set: { Seconds: 0.4 } }), visit(), [100, 900]).fired.map(f => f.t), [400], 'without a wire it goes with its block');
});
test('Animator: Seconds changed while it plays, and after its end', () => {
  const go = (steps: [number, number][]) => { let state = startFrame(); return steps.map(([t, Seconds]) => { const r = evaluateFrame(one('animator', { set: { Seconds } }), registry, visit(), state, { t, orders: [], pucks: [], touches: [] }); state = r.state; return [r.values['0/a']!.Value, ...r.inputs.map(x => x.t)]; }); };
  assert.deepEqual(go([[500, 1], [600, 2]]), [[0.5], [0.3]]); assert.deepEqual(go([[500, 1], [600, 0.2], [700, 0.2]]), [[0.5], [1, 600], [1]]); assert.deepEqual(go([[1500, 1], [1600, 4]]), [[1, 1000], [1]], 'what has ended stays at its end');
});
test('Transition: old, new and the way between them', () => {
  const r = play(follow('transition', 'Input', { set: { Seconds: 0.4 } }, 'text'), t => c(t < 100 ? 'a' : 'b'), [50, 100, 200, 400, 500, 900]);
  assert.deepEqual(r.frames.map(f => f.values['0/a']), [['a', 'a', 1], ['a', 'b', 0], ['a', 'b', 0.25], ['a', 'b', 0.75], ['a', 'b', 1], ['a', 'b', 1]].map(([From, To, Amount]) => ({ From, To, Amount })));
});
test('Transition: a change back turns round, another one waits, the last one counts, nothing jumps', () => {
  const p = follow('transition', 'Input', { set: { Seconds: 0.4 } }, 'text'), seen = (v: (t: number) => string, times: number[]) => play(p, t => c(v(t)), times).frames.map(f => { const x = f.values['0/a']!; return `${x.From}${x.To}${Math.round(x.Amount as number * 1000) / 1000}`; });
  assert.deepEqual(seen(t => t < 100 || t >= 200 ? 'a' : 'b', [50, 100, 200, 250, 300]), ['aa1', 'ab0', 'ba0.75', 'ba0.875', 'ba1']);
  const three = (t: number) => t < 100 ? 'a' : t < 200 ? 'b' : t < 300 ? 'c' : 'd';
  assert.deepEqual(seen(three, [50, 100, 200, 300, 499, 600, 900, 1000]), ['aa1', 'ab0', 'ab0.25', 'ab0.5', 'ab0.998', 'bd0.25', 'bd1', 'bd1']);
  assert.deepEqual(seen(three, [50, 100, 200, 300, 600]).at(-1), 'bd0.25', 'it starts at the exact end of the first, in any cut');
  assert.deepEqual(seen(t => t < 100 ? 'a' : t < 700 ? 'b' : 'a', [50, 100, 700, 800]), ['aa1', 'ab0', 'ba0', 'ba0.25'], 'changed after the end: it starts when it is seen');
  // What a scene shows: the text that has more than half of the way. It never goes back to one that was given up.
  const rnd = random(8); let was: string | null = null, x = 'a';
  for (const f of play(p, () => c(rnd() < 0.05 ? x = 'abcd'[Math.floor(rnd() * 4)]! : x), rate(60, 20000)).frames) { const v = f.values['0/a']!, a = v.Amount as number, now = JSON.stringify(['a', 'b', 'c', 'd'].map(k => (v.To === k ? a : 0) + (v.From === k ? 1 - a : 0)));
    if (was) JSON.parse(now).forEach((w: number, i: number) => assert.ok(Math.abs(w - JSON.parse(was!)[i]) < 0.05, `${was} ${now}`)); was = now; }
});
test('Transition: with Seconds 0 it is there at once', () => { const r = play(follow('transition', 'Input', { set: { Seconds: 0 } }, 'text'), t => c(t < 2 ? 'a' : 'b'), [1, 2, 3]); assert.deepEqual([r.problems, r.of('0/a', 'Amount'), r.of('0/a', 'To')], [[], [1, 1, 1], ['a', 'b', 'b']]); });
test('Transition: also a number, a switch and a point, from the first image on', () => {
  for (const [Kind, kind, a, b] of [['Number', 'number', 3, 7], ['Switch', 'switch', true, false], ['Point', 'point', { x: 1, y: 2 }, { x: 5, y: 2 }], ['Text', 'text', 'a', 'b']] as const) {
    const l = libraryPins('artlux/transition@1', { Kind })!; assert.deepEqual([...l.in, ...l.out].map(x => x.kind), [kind, kind, kind, 'number']);
    assert.deepEqual([...l.in, ...l.out].slice(0, 3).map(x => x.value), Array(3).fill({ number: 0, switch: false, point: { x: 0, y: 0 }, text: '' }[kind]));
    const p = project({ a: n('transition', { set: { Kind, Seconds: 1 }, in: { Input: { channel: 'c' } } }) }, '', { channels: { c: chan({ kind, start: a }) } }), r = play(p, t => c(t < 100 ? a : b), [50, 100, 600, 1200]);
    assert.deepEqual([r.problems, r.frames.map(f => f.values['0/a'])], [[], [[a, a, 1], [a, b, 0], [a, b, 0.5], [a, b, 1]].map(([From, To, Amount]) => ({ From, To, Amount }))]);
  }
});
test('Transition: its pins have the chosen kind, and equal colours are no change', () => {
  assert.deepEqual(libraryPins('artlux/transition@1', { Kind: 'Colour' })!.in[0]!.kind, 'colour'); assert.deepEqual(libraryPins('artlux/transition@1', {})!.out.map(x => x.kind), ['text', 'text', 'number']);
  const p = project({ a: n('transition', { set: { Kind: 'Colour' }, in: { Input: { channel: 'c' } } }) }, '', { channels: { c: chan({ kind: 'colour', start: { r: 0, g: 0, b: 0 } }) } });
  const r = play(p, t => c(t < 3 ? { r: 1, g: 0, b: 0 } : t < 4 ? { b: 0, g: 0, r: 1 } : { r: 1, g: 1, b: 0 }), [1, 2, 3, 4]);
  assert.deepEqual([r.problems, r.of('0/a', 'Amount'), r.last.values['0/a']!.To], [[], [1, 1, 1, 0], { r: 1, g: 1, b: 0 }]);
});

// ---- the table
const pose = (puck: 1 | 2, x: number, angle = 0, turned = angle, state: PuckPose['state'] = 'here'): PuckPose => ({ puck, at: { x, y: 5 }, angle, turned, state });
test('Puck: place, angle, turns, and what stays when it is gone', () => {
  const r = play(one('puck'), visit(), [1, 2, 3, 4, 5], { pucks: t => t === 2 ? [pose(1, 10, 90, 450)] : t === 3 ? [pose(1, 20, 90, 450, 'lost')] : t === 5 ? [pose(2, 99)] : [] });
  assert.deepEqual(r.frames.map(f => { const v = f.values['0/a']!; return [v.Here, (v.At as { x: number }).x, v.Angle, v.Turns]; }), [[false, 0, 0, 0], [true, 10, 90, 1.25], [true, 20, 90, 1.25], [false, 20, 90, 1.25], [false, 20, 90, 1.25]]);
  assert.deepEqual(r.fired.map(f => [f.pin, f.t]), [['Placed', 2], ['Lifted', 4]]);
  assert.deepEqual(play(one('puck'), visit(), [1, 2], { pucks: [pose(1, 1)] }).fired, [], 'already there: it was not placed now');
  assert.equal((now('puck', { set: { Which: '2' } }, 'At') as { x: number }).x, 0);
});
test('Puck: carried elsewhere between two images it is lifted, then placed; in its own puck UI nothing is said', () => {
  const o = { pucks: (t: number) => t === 5 ? [] : [pose(1, t < 3 ? 1 : 90)], said: (t: number) => ({ placed: t === 1 || t === 3 ? [1 as const] : [] }) }, times = [1, 2, 3, 4, 5];
  assert.deepEqual(play(one('puck'), visit(), times, o).fired.map(f => [f.pin, f.t]), [['Lifted', 3], ['Placed', 3], ['Lifted', 5]]);
  assert.deepEqual(play(one('puck', { set: { Which: '2' } }), visit(), times, { ...o, pucks: t => [pose(2, 1), ...o.pucks(t)] }).fired, [], 'the other one');
  assert.deepEqual(play(one('puck'), visit(), [1, 2, 3], { pucks: t => t < 2 ? [] : [pose(1, 1)], said: t => ({ placed: t === 2 ? [1] : [] }) }).fired.map(f => f.pin), ['Placed'], 'once');
  const p = project({ puck: n('puck:m') }, '', { pucks: { m: part('m', [], [], { a: n('puck'), b: n('puck', { set: { Which: '1' } }), c: n('puck', { set: { Which: '2' } }) }) } }), v = visit([run(2, 'puck:m', 'puck', { puck: 1 })], { pucks: { 1: { here: true, run: 2, channels: {} } } });
  assert.deepEqual(play(p, v, times, { ...o, pucks: t => t === 5 ? [] : [...o.pucks(t), pose(2, 1)] }).fired.map(f => [f.node, f.pin]), [['c', 'Lifted']]);
});
test('Puck: this one is the puck of its puck UI', () => {
  const p = project({ puck: n('puck:m') }, '', { pucks: { m: part('m', [], [], { a: n('puck'), b: n('puck', { set: { Which: '1' } }) }) } }), v = visit([run(2, 'puck:m', 'puck', { puck: 2 })], { pucks: { 2: { here: true, run: 2, channels: {} } } });
  const r = play(p, v, [1], { pucks: [pose(1, 11), pose(2, 22)] }).last.values; assert.deepEqual([r['2/a']!.At, r['2/b']!.At], [{ x: 22, y: 5 }, { x: 11, y: 5 }]);
});
test('Touches: how many, where, and a tap', () => {
  const f = (id: number, x: number) => ({ id, x, y: 0 }), at: Record<number, ReturnType<typeof f>[]> = { 0: [f(9, 1)], 100: [f(9, 1), f(1, 50)], 200: [f(1, 54), f(9, 1)], 300: [f(9, 1)], 400: [], 500: [f(2, 70)], 600: [f(2, 85)], 700: [], 800: [f(3, 5)], 1301: [], 1400: [f(4, 6)], 1900: [] };
  const ups: Record<number, number> = { 300: 1, 400: 9, 700: 2, 1301: 3, 1900: 4 }, r = play(one('touches'), visit(), Object.keys(at).map(Number), { touches: t => at[t]!, said: t => ({ ups: ups[t] ? [ups[t]] : [] }) });
  assert.deepEqual(r.of('0/a', 'Count'), [1, 2, 2, 1, 0, 1, 1, 0, 1, 0, 1, 0]); assert.deepEqual(r.of('0/a', 'Points')[2], [{ x: 1, y: 0 }, { x: 54, y: 0 }], 'the oldest first');
  assert.deepEqual(r.of('0/a', 'At').map(p => (p as { x: number }).x), [1, 1, 1, 1, 1, 70, 85, 85, 5, 5, 6, 6]);
  assert.deepEqual(r.frames.flatMap(x => x.inputs).filter(x => 'pin' in x && x.pin === 'Tapped'), [{ t: 300, kind: 'fired', run: 0, node: 'a', pin: 'Tapped', data: { x: 54, y: 0 } }, { t: 1900, kind: 'fired', run: 0, node: 'a', pin: 'Tapped', data: { x: 6, y: 0 } }], 'not the one that was there before, not one that slid, not a long one');
  const taps = (list: [ReturnType<typeof f>[], number[]?, boolean?][]) => play(one('touches'), visit(), list.map((_, i) => 100 * i + 100), { touches: t => list[t / 100 - 1]![0], said: t => ({ ups: list[t / 100 - 1]![1] ?? [], resumed: !!list[t / 100 - 1]![2] }) }).fired.filter(f => f.pin === 'Tapped').length;
  assert.deepEqual([taps([[[]], [[f(1, 50)]], [[], [1]]]), taps([[[]], [[f(1, 50)]], [[]]]), taps([[[]], [[f(1, 50)], [1]], [[]]]), taps([[[]], [[f(1, 50)]], [[], [2]]])], [1, 0, 1, 0], 'only who was lifted: not one that was taken back; also when it came and went in one image');
  assert.equal(taps([[[]], [[f(1, 50)], [1]], [[f(1, 90)]], [[], [1]]]), 2, 'the next one may have the same number');
  assert.deepEqual([59.9, 60, 60.1, 63].map(x => taps([[[]], [[f(1, 50)]], [[f(1, x)]], [[], [1]]])), [1, 1, 0, 0], '10 mm');
  assert.deepEqual([taps([[[]], [[f(1, 50)], [], true], [[], [1]]]), taps([[[]], [[f(1, 50)]], [[f(1, 50)], [], true], [[], [1]]])], [0, 1], 'found again after a restart: it came down before');
});
test('Idle: once, at its exact time; a hand starts it again, what lies still does not', () => {
  const p = one('idle', { set: { Seconds: 1 } }), all = (times: number[], o: Parameters<typeof play>[3]) => play(p, visit(), times, o);
  assert.deepEqual(all([300, 5000], {}).fired.map(f => [f.pin, f.t]), [['Goes Idle', 1000]]); assert.deepEqual(all(rate(60, 5000), { pucks: [pose(1, 0)], touches: () => [{ id: 7, x: 3, y: 3 }] }).fired.map(f => f.t), [1000], 'a puck and a bag that were there');
  const r = all([500, 900, 1000, 1500, 1899, 1901, 2500, 3000], { touches: t => t === 900 ? [{ id: 1, x: 0, y: 0 }] : [], pucks: t => t >= 2500 ? [pose(1, 0)] : [] });
  assert.deepEqual(r.fired.map(f => [f.pin, f.t]), [['Goes Idle', 2000], ['Goes Active', 2500]], 'somebody at 900 found it active still'); assert.deepEqual(r.of('0/a', 'Active'), [true, true, true, true, true, true, true, true]); assert.deepEqual(r.of('0/a', 'Since'), [0.5, 0, 0, 0.5, 0.899, 0.901, 0, 0.5]);
  assert.equal(all([500, 1000, 1200], {}).of('0/a', 'Active').join(), 'true,false,false');
  const late = all([500, 1000, 1500, 2000], { touches: t => t >= 1000 ? [{ id: 1, x: 0, y: 0 }] : [] }); assert.deepEqual([late.fired.map(f => [f.pin, f.t]), late.of('0/a', 'Since')], [[['Goes Idle', 2000]], [0.5, 0, 0.5, 1]], 'somebody in the very millisecond');
  const move = (x: (t: number) => number, turned: (t: number) => number) => all(rate(60, 3000), { pucks: t => [pose(1, x(t), 0, turned(t))] }).fired.map(f => Math.round(f.t));
  assert.deepEqual(move(t => Math.sin(t) * 1.4, t => Math.cos(t) * 1.4), [1000], 'trembling is nobody'); assert.deepEqual(move(t => t / 200, () => 0), [], 'slowly is somebody'); assert.deepEqual(move(() => 0, t => t / 200), [], 'turning too');
});
test('Idle: Busy holds the time while a film plays, the whole time follows, and it wakes nobody', () => {
  const p = project({ a: n('idle', { set: { Seconds: 1 }, in: { Busy: { channel: 'c' } } }) }, '', { channels: { c: chan({ kind: 'switch', start: false }) } }), go = (busy: (t: number) => boolean) => play(p, t => visit([], { channels: { c: busy(t) } }), rate(50, 6000)).fired.map(f => [f.pin, Math.round(f.t / 50)]);
  assert.deepEqual(go(t => t > 500 && t < 3000), [['Goes Idle', 80]], 'one second after the film'); assert.deepEqual(go(() => true), []); assert.deepEqual(go(t => t > 2000), [['Goes Idle', 20]], 'the film of the rest wakes nobody');
});
test('Idle: after a restart the same bag has another number, and is nobody', () => {
  const p = one('idle', { set: { Seconds: 1 } }), bag = (id: number, x = 3) => [{ id, x, y: 3 }], go = (late: (t: number) => FrameIn['touches'], pucks?: (t: number) => PuckPose[]) => play(p, visit(), rate(60, 4000), { touches: t => t < 2000 ? bag(7) : t < 2070 ? [] : late(t), said: t => ({ resumed: t >= 2000 && t < 2200 }), ...(pucks && { pucks }) });
  assert.deepEqual(go(() => bag(1)).fired.map(f => f.t), [1000]); assert.deepEqual(go(() => []).fired.map(f => f.t), [1000], 'taken away meanwhile');
  assert.equal(go(t => bag(1, t > 2500 ? 20 : 3)).fired.map(f => f.pin).join(), 'Goes Idle,Goes Active,Goes Idle', 'moved after that: somebody'); assert.equal(go(() => bag(1), t => t > 2100 ? [pose(1, 0)] : []).fired.map(f => f.pin).join(), 'Goes Idle,Goes Active,Goes Idle', 'a puck is known by itself');
});
test('restart in the middle: the same values, no event twice, none for what was already so', () => {
  const p = project({ i: n('idle', { set: { Seconds: 0.7 } }), k: n('puck'), t: n('touches'), h: n('threshold', { in: { Value: { channel: 'c' }, Limit: { value: 0.5 } } }), m: n('animator', { set: { Seconds: 0.9 } }), s: n('transition', { set: { Kind: 'Number' }, in: { Input: { channel: 'c' } } }) }, '', { channels: { c: chan() } });
  const o = { pucks: (t: number) => t > 300 && t < 1500 ? [pose(1, t / 10)] : [], touches: (t: number) => t > 600 && t < 800 ? [{ id: 1, x: 1, y: 1 }] : [], said: (t: number) => ({ ups: t >= 800 && t < 816 ? [1] : [] }) }, v = (t: number) => c(t < 400 ? 0 : 1);
  const a = play(p, v, rate(60, 4000), o), b = play(p, v, rate(60, 4000), { ...o, save: true }); assert.deepEqual(a.frames, b.frames);
  assert.deepEqual(a.fired.map(f => f.pin).sort(), ['Down', 'Finished', 'Goes Above', 'Goes Idle', 'Lifted', 'Placed', 'Tapped', 'Up']);
});

test('frame rate: 30, 60, 144 images per second and random cuts give the same values and the same events', () => {
  const p = project({ f: n('video-file', { set: { File: 'x' } }), g: n('video-file', { set: { File: 'y' } }), tl: n('timeline', { set: { Length: 1234.5 } }), lfo: n('lfo', { in: { Speed: { value: 0.73 } } }), sm: n('damper', { in: { Input: { value: 3 } } }), b: n('block:b') },
    'f.Film > tl.Film 1; g.Film > tl.Film 2', { blocks: { b: part('b', [], [pin('X')], { l: n('lfo', { in: { Speed: { value: 1.9 } } }), m: n('multiply', { in: { B: { value: 2 } } }) }, 'l.Wave > m.A; m.Result > out.X') } });
  const orders = [start(77.7), start(500.123), start(2222.2)], marks = [300, 1000, 1900, 2500, 4000], v = visit([run(1, 'block:b', 'b', { since: 12.5 })]);
  const result = (times: number[]) => {
    const all = [...new Set([...times, ...marks])].sort((a, b) => a - b), r = play(p, v, all, { orders });
    return { fired: r.fired, values: marks.map(m => r.frames[all.indexOf(m)]!.values) };
  };
  const ref = result(rate(60, 4000)), rnd = random(11);
  assert.deepEqual(ref.fired.map(f => f.t.toFixed(3)), ['1734.623', '3456.700']);
  const same = (a: unknown, b: unknown): void => { if (typeof a === 'number') near(b as number, a, 1e-6); else if (typeof a === 'object' && a) { assert.deepEqual(Object.keys(a), Object.keys(b as object)); for (const k in a) same((a as any)[k], (b as any)[k]); } else assert.equal(a, b); };
  for (const times of [rate(30, 4000), rate(144, 4000), [4000], ...Array.from({ length: 30 }, () => cuts(rnd, 1 + Math.floor(rnd() * 90), 4000))]) {
    const r = result(times);
    assert.equal(r.fired.length, ref.fired.length); r.fired.forEach((f, i) => near(f.t, ref.fired[i]!.t, 1e-3));
    r.values.forEach((x, i) => same(ref.values[i], x));
  }
});
test('frame rate: with moving inputs, 30 and 144 differ by less than 1 % of the range', () => {
  const p = project({ a: n('lfo', { in: { Speed: { value: 0.8 } } }), k: n('multiply', { in: { B: { value: 2 } } }), l: n('lfo'), s: n('damper', { in: { Time: { value: 0.3 } } }), z: n('damper', { in: { Input: { channel: 'c' } } }) }, 'a.Wave > k.A; k.Result > l.Speed; a.Wave > s.Input; a.Wave > z.Time', { channels: { c: chan() } });
  const v = (t: number) => visit([], { channels: { c: Math.sin(t / 300) } });
  const marks = [500, 1000, 1500, 2000, 3500, 5000], get = (hz: number) => { const times = [0, ...rate(hz, 5000)], r = play(p, v, times); return marks.map(m => { const f = r.frames[times.findIndex(t => Math.abs(t - m) < 1e-6)]!.values; return [f['0/l']!.Wave, f['0/s']!.Output, f['0/z']!.Output] as number[]; }); };
  const slow = get(30), fast = get(144);
  slow.forEach((r, i) => r.forEach((x, j) => near(x, fast[i]![j]!, j === 2 ? 0.02 : 0.01)));
});
test('Idle: Somebody is a hand that stays: no rest while it is on, and turning on wakes', () => {
  const p = project({ a: n('idle', { set: { Seconds: 1 }, in: { Somebody: { channel: 'c' } } }) }, '', { channels: { c: chan({ kind: 'switch', start: false }) } }), go = (on: (t: number) => boolean) => play(p, t => visit([], { channels: { c: on(t) } }), rate(50, 6000));
  const r = go(t => t >= 1500 && t < 3000); assert.deepEqual(r.fired.map(f => [f.pin, Math.round(f.t / 20)]), [['Goes Idle', 50], ['Goes Active', 75], ['Goes Idle', 199]]); assert.equal(r.of('0/a', 'Since')[120], 0);
  assert.deepEqual(go(() => true).fired, [], 'also at the start: quiet'); assert.deepEqual(go(t => t > 500).fired, [], 'on while it was active: nothing to say');
  assert.deepEqual(play(p, visit([], { channels: { c: true } }), [500, 5000]).fired, [], 'a long image is no rest either');
});
