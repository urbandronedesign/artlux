// The small nodes: decide, keep and count, round and mix, words, chance, zones, a value on the canvas, and the node Channel. Each with its edges.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { GraphNode, Order, Project, Value } from '@artlux/ix-contracts';
import { evaluateFrame, registry, startFrame } from '../src/index.ts';
import { cuts, event, freeze, json, n, near, part, play, project, random, rate, run, visit } from './help.ts';

type In = Record<string, Value>;
const vals = (i: In) => Object.fromEntries(Object.entries(i).map(([k, value]) => [k, { value }])), pt = (x: number, y: number) => ({ x, y });
const one = (use: string, i: In = {}, set: In = {}): Project => project({ a: n(use, { in: vals(i), set }) });
/** What it gives at once. */
const now = (use: string, i: In = {}, set: In = {}) => { const r = play(one(use, i, set), visit(), [16]); assert.deepEqual(r.problems, [], use); return r.last.values['0/a']!; };
/** A list has no field to write it into: Cons or an IOBox gives it. `src` are these. */
const fed = (use: string, lists: Record<string, string>, i: In = {}, set: In = {}, more: Record<string, GraphNode> = {}, w = '') => project({ a: n(use, { in: vals(i), set }), ...Object.fromEntries(Object.entries(lists).map(([k, List], j) => [`l${j}`, n('io-box', { set: { Kind: 'List', List } })])), ...more }, [...Object.keys(lists).map((k, j) => `l${j}.Output > a.${k}`), w].filter(Boolean).join('; '));
const out = (p: Project, pin: string, times = [16], orders: Order[] = []) => { const r = play(p, visit(), times, { orders }); return r.of('0/a', pin); };
const firedOf = (p: Project, times: number[], orders: Order[], name: string) => play(p, visit(), times, { orders }).fired.filter(f => f.pin === name).map(f => f.t);

test('Lerp: exact at both ends, goes on beyond them, mixes colours and places, takes lists', () => {
  assert.equal(now('lerp').Result, 0.5); for (const [u, x] of [[0, 0.1], [1, 0.7], [2, 1.3]] as const) near(now('lerp', { A: 0.1, B: 0.7, Amount: u }).Result, x);
  assert.equal(now('lerp', { A: 0.1, B: 0.7, Amount: 1 }).Result, 0.7);
  assert.deepEqual(now('lerp', { Amount: 0.25 }, { Kind: 'Colour' }).Result, { r: 0.25, g: 0.25, b: 0.25 }, 'black to white'); assert.deepEqual(now('lerp', { Amount: 9 }, { Kind: 'Colour' }).Result, { r: 1, g: 1, b: 1 });
  assert.deepEqual(now('lerp', { A: pt(0, 10), B: pt(100, 20), Amount: 0.5 }, { Kind: 'Point' }).Result, pt(50, 15));
  assert.deepEqual(out(fed('lerp', { Amount: '0, 0.5, 1' }, { B: 10 }), 'Result')[0], [0, 5, 10]); assert.deepEqual(out(fed('lerp', { Amount: '' }), 'Result')[0], []);
});
test('Round: nearest, down and up; the dust of a division does not count; Step 0 changes nothing', () => {
  const r = (Input: number, Step: number, Mode: string) => now('round', { Input, Step }, { Mode }).Output;
  assert.deepEqual([r(2.4, 1, 'Nearest'), r(2.5, 1, 'Nearest'), r(-0.5, 1, 'Down'), r(-0.5, 1, 'Up'), r(0.2, 1, 'Up')], [2, 3, -1, 0, 1]);
  assert.equal(r(0.3, 0.1, 'Down'), 0.3); assert.equal(r(0.7, 0.1, 'Up'), 0.7); assert.equal(r(100, 30, 'Nearest'), 90); assert.equal(r(1.234, 0, 'Down'), 1.234);
  assert.deepEqual(out(fed('round', { Input: '1.2, 7.9' }), 'Output')[0], [1, 8]);
});
test('Distance: how far and where, 0 is up and 90 to the right', () => {
  const d = (x: number, y: number) => { const v = now('distance', { To: pt(x, y) }); return [v.Distance, v.Angle]; };
  assert.deepEqual([d(0, -5), d(5, 0), d(0, 5), d(-5, 0), d(0, 0), d(3, 4)[0]], [[5, 0], [5, 90], [5, 180], [5, 270], [0, 0], 5]);
  const p = project({ r: n('circular-spread', { in: vals({ Count: 4, Radius: 10 }) }), a: n('distance') }, 'r.Points > a.To'), v = play(p, visit(), [16]).last.values['0/a']!;
  (v.Distance as number[]).forEach(x => near(x, 10)); (v.Angle as number[]).forEach((x, i) => near(x, i * 90));
});
test('Separate: at each line or each comma; empty ones keep their place, but not the last ones', () => {
  const s = (i: In) => now('separate', i); assert.deepEqual([s({ Text: 'a b\r\n\n c \n\n' }).Parts, s({ Text: 'a b\n\nc' }).Count], [['a b', '', 'c'], 3]);
  assert.deepEqual(s({ Text: 'a, b,c\nd', Separator: ',' }).Parts, ['a', 'b', 'c\nd']); assert.deepEqual([s({ Text: '' }).Parts, s({ Text: '' }).Count], [[], 0]); assert.deepEqual(s({ Text: ['a\nb', 'c'] as unknown as Value }).Parts, ['a', 'b', 'c']);
});
test('FormatText: all places at once, numbers short, unknown letters stay', () => {
  const t = (i: In) => now('format-text', i).Result;
  assert.equal(t({ A: 3, B: 'of 7' }), '3 of 7'); assert.equal(t({ Text: '{B}{A}{B}{E}{a}', A: '{B}', B: 1.23456 }), '1.235{B}1.235{E}{a}', 'what A brings is not read again'); assert.equal(t({}), ' '); assert.equal(t({ Text: 'plain' }), 'plain'); assert.equal(t({ Text: '{A}', A: -0.0001 }), '0');
  assert.deepEqual(out(fed('format-text', { A: '1, 2' }, { Text: 'no. {A}' }), 'Result')[0], ['no. 1', 'no. 2']);
});
test('=: numbers with a margin, texts letter by letter, never one like the other', () => {
  const e = (A: Value, B: Value, Kind = 'Number', Margin = 0) => now('equal', { A, B, Margin }, { Kind }).Result;
  assert.deepEqual([e(1, 1), e(1, 2), e(0.1 + 0.2, 0.3), e(1, 1.4, 'Number', 0.5), e('Tea', 'Tea', 'Text'), e('Tea', 'tea', 'Text')], [true, false, true, true, true, false]);
  assert.deepEqual(out(fed('equal', { A: '1, 2, 2, x' }, { B: 2 }), 'Result')[0], [false, true, true, false]);
  assert.equal(out(fed('equal', {}, { B: 1 }, {}, { t: n('format-number', { in: vals({ Value: 1 }) }) }, 't.Text > a.A'), 'Result')[0], false, 'the text 1 is not the number 1');
});
test('AND, OR, NOT: several wires and lists together; nothing at all is off', () => {
  const s = (On: boolean) => n('io-box', { set: { Kind: 'Switch', On } }), of = (use: string, ...l: boolean[]) => play(project({ a: n(use), ...Object.fromEntries(l.map((x, i) => [`s${i}`, s(x)])) }, l.map((_, i) => `s${i}.Output > a.Input`).join('; ')), visit(), [16]).last.values['0/a']!.Output;
  assert.deepEqual([of('and'), of('and', true), of('and', true, true), of('and', true, false)], [false, true, true, false]); assert.deepEqual([of('or'), of('or', false, true), of('or', false, false)], [false, true, false]); assert.deepEqual([of('not'), of('not', true)], [true, false]);
  assert.equal(out(fed('and', { Input: '1, 0.4' }), 'Output')[0], false); assert.equal(out(fed('or', { Input: '1, 0.4' }), 'Output')[0], true); assert.equal(out(fed('and', { Input: '' }), 'Output')[0], false); assert.deepEqual(out(fed('not', { Input: '1, 0' }), 'Output')[0], [false, true]);
});
test('S+H: the value of the beginning, then that of each Sample; a list as it is', () => {
  const p = (Kind = 'Number') => project({ w: n('stopwatch'), a: n('sample-hold', { set: { Kind } }) }, 'w.Time > a.Input'), v = out(p(), 'Output', [100, 200, 300, 400], [event(250, 0, 'a', 'Sample')]);
  [0.1, 0.1, 0.3, 0.3].forEach((x, i) => near(v[i], x));
  assert.deepEqual(out(fed('sample-hold', { Input: '1, 2' }, {}, { Kind: 'List' }), 'Output')[0], [1, 2]); assert.equal(now('sample-hold', { Input: 'hi' }, { Kind: 'Text' }).Output, 'hi');
});
test('MonoFlop: on for its time, by the exact moment; Reset is quiet; 0 seconds is only an event', () => {
  const p = (Seconds: number, Again = 'Begin again') => one('mono-flop', { Seconds }, { Again }), start = (...l: number[]) => l.map(t => event(t, 0, 'a', 'Start')), ends = (q: Project, o: Order[], hz = 60) => firedOf(q, rate(hz, 5000), o, 'Ended');
  for (const hz of [30, 60, 144]) { assert.deepEqual(ends(p(1), start(105), hz), [1105]); assert.deepEqual(ends(p(1), start(105, 600), hz), [1600]); assert.deepEqual(ends(p(1, 'Ignore'), start(105, 600), hz), [1105]); assert.deepEqual(ends(p(1), start(100, 2000), hz), [1100, 3000]); }
  assert.deepEqual(ends(p(1), [...start(100), event(500, 0, 'a', 'Reset')]), []); assert.deepEqual(ends(p(0), start(100)), [100]); assert.deepEqual(out(p(0), 'On', [50, 100, 150], start(90)), [false, false, false]);
  assert.deepEqual(out(p(1), 'On', [50, 200, 1050, 1200], start(100)), [false, true, true, false]); near(out(p(1), 'Time Left', [50, 200], start(100))[1], 0.9);
  // Both in one long image: it was over before it began again.
  assert.deepEqual(firedOf(p(0.1), [10, 1000], start(100, 500), 'Ended'), [200, 600]);
});
test('Counter: the four ways, up against down, a reset in between, and limits that are the wrong way round', () => {
  const c = (l: string, i: In = {}, set: In = {}) => { let t = 10; const o = l.split('').map(x => event(t += 100, 0, 'a', { u: 'Up', d: 'Down', r: 'Reset' }[x]!)); return out(one('counter', { Max: 2, ...i }, set), 'Value', [16, ...o.map((_, k) => 116 + k * 100)], o); };
  assert.deepEqual(c('uuudd'), [0, 1, 2, 2, 1, 0]); assert.deepEqual(c('uuuudd', {}, { Mode: 'Wrap' }), [0, 1, 2, 0, 1, 0, 2]); assert.deepEqual(c('uuuuu', {}, { Mode: 'Mirror' }), [0, 1, 2, 1, 0, 1]); assert.deepEqual(c('uuudddd', {}, { Mode: 'Endless' }), [0, 1, 2, 3, 2, 1, 0, -1]);
  assert.deepEqual(c('uru'), [0, 1, 0, 1]); assert.deepEqual(c('uuu', { Step: 0.1, Max: 1 }).at(-1), 0.3); assert.deepEqual(c('uu', { Max: 1 }, { Mode: 'Wrap' }), [0, 1, 0], 'on and off'); assert.deepEqual(c('uuu', { Max: 10, Step: 4 }, { Mode: 'Wrap' }), [0, 4, 8, 0]);
  assert.equal(out(one('counter', { Max: 5 }), 'Value', [16, 32], [event(20, 0, 'a', 'Up'), event(21, 0, 'a', 'Down'), event(22, 0, 'a', 'Up')])[1], 1);
  const r = play(one('counter', { Min: 5, Max: 1 }), visit(), [16, 32], { orders: [event(20, 0, 'a', 'Up')] }); assert.equal(r.last.values['0/a']!.Value, 5); assert.match(r.problems[0]!.text, /Max is lower/);
  assert.deepEqual(firedOf(one('counter', { Max: 1 }), [16, 32, 48, 64], [event(20, 0, 'a', 'Up'), event(40, 0, 'a', 'Up')], 'Changed'), [32], 'at its limit nothing changes'); assert.deepEqual(out(one('counter', { Max: 1 }), 'At Max', [16, 32], [event(20, 0, 'a', 'Up')]), [false, true]);
});
test('Changed: not at the start, then at every other value; a margin looks back to the last time; a long list stays a short memory', () => {
  const t = (w: string, more: In = {}) => firedOf(project({ s: n('stopwatch'), r: n('round', { in: vals({ Step: 0.5 }), set: { Mode: 'Down' } }), a: n('changed', { in: vals(more) }) }, w), rate(10, 2000), [], 'Changed');
  assert.deepEqual(t('s.Time > r.Input; r.Output > a.Input'), [500, 1000, 1500, 2000]); assert.deepEqual(t('s.Time > a.Input', { Margin: 0.95 }), [1100, 2000 + 0].slice(0, 1).concat([]), 'slow drifting is found too');
  const long = (wire: string) => play(project({ s: n('stopwatch'), r: n('round', { set: { Mode: 'Down' } }), l: n('linear-spread', { in: vals({ Count: 5000 }) }), a: n('changed') }, `l.Values > a.Input; s.Time > r.Input; ${wire}`), visit(), rate(10, 2000));
  assert.equal(long('').fired.length, 0); const m = long('r.Output > l.Centre'); assert.deepEqual(m.fired.map(f => f.t), [1000, 2000]); assert.ok(JSON.stringify(m.last.state.memory['0/a']).length < 120);
});
test('Switch: the first is 0, it goes round over those that are used, and gives any kind', () => {
  const s = (Which: number, i: In = {}, Kind = 'Text') => now('choose', { Which, ...i }, { Kind }).Output, l = { 'Input 1': 'a', 'Input 2': 'b', 'Input 3': 'c' };
  assert.deepEqual([0, 1, 2, 3, -1, 1.9].map(w => s(w, l)), ['a', 'b', 'c', 'a', 'c', 'b']); assert.equal(s(1, { 'Input 1': 'a', 'Input 4': 'd' }), ''); assert.equal(s(3, { 'Input 1': 'a', 'Input 4': 'd' }), 'd'); assert.equal(s(5), ''); assert.equal(now('choose').Output, null);
  const p = project({ x: n('fill', { in: vals({ Colour: { r: 1, g: 0, b: 0 } }) }), y: n('fill'), a: n('choose', { in: vals({ Which: 1 }) }) }, 'x.Picture > a.Input 1; y.Picture > a.Input 2'), v = play(p, visit(), [16]).last.values; assert.deepEqual(v['0/a']!.Output, v['0/y']!.Picture);
  assert.deepEqual(out(fed('choose', { 'Input 1': '1, 2' }, {}, { Kind: 'List' }), 'Output')[0], [1, 2]);
  const eye = play(project({ far: n('camera'), near: n('orbit-camera'), a: n('choose', { in: vals({ Which: 1 }), set: { Kind: 'Camera' } }), view: n('renderer-3d') }, 'far.Camera > a.Input 1; near.Camera > a.Input 2; a.Output > view.Camera'), visit(), [0]);
  assert.deepEqual([(eye.last.values['0/a']!.Output as { of: string; node: string }).of, (eye.last.values['0/a']!.Output as { node: string }).node, eye.problems], ['camera', 'near', []]);
  assert.equal(play(project({ v: n('video-file', { set: { File: 'assets/a.mp4' } }), a: n('choose', { set: { Kind: 'Film' } }) }, 'v.Film > a.Input 1'), visit(), [16]).last.values['0/a']!.Output, 'assets/a.mp4');
});
test('Route is the Switch of before: an old project goes on', () => { const p = project({ x: n('fill'), a: n('switch', { in: vals({ Which: 1 }) }) }, 'x.Picture > a.In'), v = play(p, visit(), [16]).last.values['0/a']!; assert.equal(v.Left, null); assert.ok(v.Right); });
test('IOBox: gives what is written, within Min and Max; a wire counts more and has no limits', () => {
  assert.equal(now('io-box', {}, { Value: 5 }).Output, 5); assert.equal(now('io-box', {}, { Value: 5, Min: 0, Max: 1 }).Output, 1); assert.equal(now('io-box', {}, { Kind: 'Text', Text: 'hi' }).Output, 'hi'); assert.equal(now('io-box', {}, { Kind: 'Switch', On: true }).Output, true); assert.deepEqual(now('io-box', {}, { Kind: 'Point', Point: pt(1, 2) }).Output, pt(1, 2)); assert.deepEqual(now('io-box', {}, { Kind: 'Colour' }).Output, { r: 1, g: 1, b: 1 });
  assert.deepEqual(now('io-box', {}, { Kind: 'List', List: '1, two ,, -.5\n3e1' }).Output, [1, 'two', -0.5, 30]); assert.deepEqual(now('io-box', {}, { Kind: 'List', List: '' }).Output, []);
  assert.equal(play(project({ x: n('io-box', { set: { Value: 9 } }), a: n('io-box', { set: { Value: 5, Min: 0, Max: 1 } }) }, 'x.Output > a.Input'), visit(), [16]).last.values['0/a']!.Output, 9);
});

// ---- what others got
test('LinearSpread and GridSpread: On the edge the ends are reached, and Between is as before', () => {
  (now('linear-spread', { Count: 3, Width: 600 }).Values as number[]).forEach((x, i) => near(x, [-200, 0, 200][i]!)); assert.deepEqual(now('linear-spread', { Count: 3, Width: 600 }, { Ends: 'On the edge' }).Values, [-300, 0, 300]); assert.deepEqual(now('linear-spread', { Count: 1 }, { Ends: 'On the edge' }).Values, [0]);
  assert.deepEqual(now('grid-spread', { Columns: 2, Rows: 2, Width: 100, Height: 60 }, { Ends: 'On the edge' }).Points, [pt(-50, -30), pt(50, -30), pt(-50, 30), pt(50, 30)]);
});
test('LFO: four shapes of one wave, and a square one is only 0 or 1', () => {
  const w = (Shape: string) => out(one('lfo', { Speed: 1 }, { Shape }), 'Wave', [0, 125, 250, 375, 625, 750, 875]) as number[];
  w('Triangle').forEach((x, i) => near(x, [0.5, 0.75, 1, 0.75, 0.25, 0, 0.25][i]!)); assert.deepEqual(w('Square'), [1, 1, 1, 1, 0, 0, 0]); w('Sawtooth').forEach((x, i) => near(x, [0, 0.125, 0.25, 0.375, 0.625, 0.75, 0.875][i]!)); near(w('Sine')[2]!, 1);
});
test('FrameDelay holds any kind', () => { assert.deepEqual(out(fed('framedelay', { Input: 'a, b' }, {}, { Kind: 'List' }), 'Output', [10, 20]), [[], ['a', 'b']]); assert.deepEqual(out(one('framedelay', { Input: 'x' }, { Kind: 'Text' }), 'Output', [10, 20]), ['', 'x']); });

// ---- zones
const zone = (i: In, set: In = {}, more: Record<string, GraphNode> = {}, w = '') => project({ a: n('hit-zone', { in: vals(i), set }), ...more }, w);
/** One finger that goes through these places, one for each image. */
const walk = (l: ([number, number] | null)[], i: In = {}, set: In = {}) => { const p = project({ t: n('touches'), a: n('hit-zone', { in: vals(i), set }) }, 't.Points > a.Points'), times = l.map((_, k) => (k + 1) * 10); const r = play(p, visit(), times, { touches: t => { const q = l[Math.round(t / 10) - 1]; return q ? [{ id: 1, x: q[0], y: q[1] }] as never : []; } }); return { ev: r.fired.filter(f => f.pin.startsWith('Goes')).map(f => `${f.pin} ${f.t}`), inside: r.of('0/a', 'Inside') }; };
test('HitZone: in, out, the margin, and nothing at the start', () => {
  const near0 = { 'Zone At': pt(0, 0), Width: 100, Margin: 10 };
  assert.deepEqual(walk([[200, 0], [40, 0], [55, 0], [61, 0], [55, 0]], near0), { ev: ['Goes In 20', 'Goes Out 40'], inside: [false, true, true, false, false] });
  assert.deepEqual(walk([[0, 0], [0, 0], null, [0, 0]], near0).ev, ['Goes Out 30', 'Goes In 40'], 'what lies there at the start is quiet');
  assert.deepEqual(walk([[45, 45]], near0).inside, [false], 'a circle'); assert.deepEqual(walk([[45, 45]], { ...near0, Height: 100 }, { Shape: 'Rectangle' }).inside, [true]); assert.deepEqual(walk([[45, 45]], { ...near0, Height: 50 }, { Shape: 'Rectangle' }).inside, [false]);
  assert.equal(now('hit-zone', { Here: false }).Inside, false); assert.equal(now('hit-zone').Inside, true);
});
test('HitZone: every place with every zone, which one it is, and how many are too many', () => {
  const p = zone({ Width: 50 }, {}, { g: n('grid-spread', { in: vals({ Columns: 3, Rows: 1, Width: 300 }) }), c: n('grid-spread', { in: vals({ Columns: 2, Rows: 1, Width: 200 }) }), x: n('add', { in: vals({ B: 50 }) }), j: n('point-join') }, 'g.Points > a.Zone At; c.X > x.A; x.Result > j.X; j.Point > a.Points');
  const v = play(p, visit(), [16]).last.values['0/a']!; assert.deepEqual([v.Inside, v.Zone, v.Count], [[false, true, true], 1, [0, 1, 1]]);
  const none = play(zone({}, {}, { g: n('grid-spread', { in: vals({ Columns: 0 }) }) }, 'g.Points > a.Zone At'), visit(), [16]).last.values['0/a']!; assert.deepEqual([none.Inside, none.Zone, none.Count], [[], -1, []]);
  const many = play(zone({}, {}, { g: n('grid-spread', { in: vals({ Columns: 50, Rows: 50 }) }) }, 'g.Points > a.Zone At'), visit(), [16]); assert.equal((many.last.values['0/a']!.Inside as Value[]).length, 1000); assert.match(many.problems[0]!.text, /first 1000 of 2500/);
});

type Values = Record<string, Value>;
/** Points made by hand, one image after the other; 100 ms each, from 100 on. `i` changes by image: 'Points', 'Ids', 'Here'. */
const crowd = (l: In[], fixed: In = {}, o: { save?: boolean; resumed?: number; times?: number[] } = {}) => {
  const times = o.times ?? l.map((_, k) => (k + 1) * 100);
  let state = startFrame(); const fired: string[] = [], seen: Values[] = [], memory: unknown[] = [];
  times.forEach((t, k) => {
    const p = freeze(project({ a: n('hit-zone', { in: vals({ ...fixed, ...l[k]! }) }) }));
    const r = evaluateFrame(p, registry, freeze(visit()), freeze(state), freeze({ t, orders: [], pucks: [], touches: [], ...(o.resumed === t && { resumed: true }) }));
    assert.deepEqual(r.problems, []);
    state = o.save ? json(r.state) : r.state; seen.push(r.values['0/a']!); memory.push(json(r.state.memory['0/a']));
    fired.push(...r.inputs.flatMap(f => f.kind === 'fired' && f.pin.startsWith('Goes') ? [`${f.pin} ${t}`] : []));
  });
  return { fired, seen, memory, of: (pin: string) => seen.map(v => v[pin]) };
};
const P = (...x: (number | null)[]) => x.map(v => pt(v ?? 999, 0)), two = { 'Zone At': [pt(0, 0), pt(1000, 0)], Width: 100, Margin: 40 };
test('HitZone: the margin, the waiting and the leaving follow the number of Ids', () => {
  // Three people; the first leaves the list, so the others move up in it. Both are in the margin then, and the margin holds only who was in.
  const l = [{ Points: P(500, 0, 1000), Ids: [7, 8, 9] }, { Points: P(80, 1080), Ids: [8, 9] }, { Points: P(80, 1080), Ids: [8, 9] }];
  const r = crowd(l, two); assert.deepEqual(r.of('Count'), [[1, 1], [1, 1], [1, 1]]); assert.deepEqual(r.fired, []);
  assert.deepEqual(crowd(l.map(i => ({ Points: i.Points })), two).of('Count')[1], [0, 0], 'by place it holds the wrong ones');
  // Waiting goes on for the same number in another place of the list.
  const w = crowd([{ Points: P(500, 500), Ids: [1, 2] }, { Points: P(500, 0), Ids: [1, 2] }, { Points: P(0), Ids: [2] }, { Points: P(0), Ids: [2] }], { ...two, 'In After': 0.2 });
  assert.deepEqual(w.fired, ['Goes In 400']);
  // Shorter than Points: the rest go by place. Twice the same: the first counts.
  assert.deepEqual(crowd([{ Points: P(0, 0, 0), Ids: [5] }], two).of('Count'), [[3, 0]]);
  assert.deepEqual(crowd([{ Points: P(0, 1000), Ids: [5, 5] }], two).of('Count'), [[1, 0]]);
});
test('HitZone: In After and Out After, and a flicker makes no event', () => {
  const set = { ...two, 'In After': 0.2, 'Out After': 0.5 }, on = { Points: P(0) }, off = { Points: P(500) }, gone = { Points: [] as ReturnType<typeof pt>[] };
  // A first image with nobody, so that who comes is new.
  assert.deepEqual(crowd([off, on, off, on, off, off, off, off, off, off, off], set).fired, [], 'out within In After: never came');
  const r = crowd([off, on, on, on, off, on, gone, on, off, off, off, off, off, off], set);
  assert.deepEqual(r.fired, ['Goes In 400', 'Goes Out 1400'], 'exact to the image');
  assert.deepEqual(r.of('Count').map(c => (c as number[])[0]), [0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0]);
  // Gone from the list, and by Here off.
  assert.deepEqual(crowd([on, gone, gone, gone, gone, gone, gone], set).fired, ['Goes Out 700']);
  assert.deepEqual(crowd([on, { ...on, Here: false }, { ...on, Here: false }], { ...two, 'Out After': 0.2 }).fired, [], 'not yet');
  assert.deepEqual(crowd([on, { ...on, Here: false }, { ...on, Here: false }, { ...on, Here: false }], { ...two, 'Out After': 0.2 }).fired, ['Goes Out 400']);
  // Gone from the list keeps the margin; seen outside does not.
  assert.deepEqual(crowd([on, gone, { Points: P(80) }, { Points: P(80) }], { ...two, 'Out After': 0.2 }).fired, []);
  assert.deepEqual(crowd([on, off, { Points: P(80) }, { Points: P(80) }], { ...two, 'Out After': 0.2 }).fired, ['Goes Out 400']);
  // A time that does not move lets nobody wait longer; uneven images are exact too.
  assert.deepEqual(crowd([off, on, on, on, on], set, { times: [10, 20, 20, 20, 219] }).fired, []);
  assert.deepEqual(crowd([off, on, on], set, { times: [10, 20, 220] }).fired, ['Goes In 220']);
});
test('HitZone: first image and after a restart, who is inside counts at once and is quiet', () => {
  const set = { ...two, 'In After': 1 };
  const first = crowd([{ Points: P(0) }], set); assert.deepEqual([first.of('Count')[0], first.fired], [[1, 0], []]);
  const again = crowd([{ Points: P(500) }, { Points: P(0) }, { Points: P(0) }], set, { resumed: 200 }); assert.deepEqual([again.of('Count')[1], again.fired], [[1, 0], []]);
});
test('HitZone: Time goes on over a change of persons, and is 0 when empty', () => {
  const one = { 'Zone At': pt(0, 0), Width: 100 };
  const r = crowd([{ Points: P(500) }, { Points: P(0, 500) }, { Points: P(0, 500) }, { Points: P(500, 0) }, { Points: P(500, 0) }, { Points: P(500, 500) }, { Points: P(0) }], one);
  assert.deepEqual(r.of('Time'), [0, 0, 0.1, 0.2, 0.3, 0, 0]); assert.deepEqual(r.fired, ['Goes In 200', 'Goes Out 600', 'Goes In 700']);
  assert.deepEqual(crowd([{ Points: P(0) }, { Points: P(0) }], { 'Zone At': [pt(0, 0), pt(1000, 0)], Width: 100 }).of('Time'), [[0, 0], [0.1, 0]]);
});
test('HitZone: a saved visit, its memory, empty lists and the most', () => {
  const set = { ...two, 'In After': 0.2, 'Out After': 0.5 }, l = [{ Points: P(500), Ids: [1] }, { Points: P(0), Ids: [1] }, { Points: P(0), Ids: [1] }, { Points: P(0), Ids: [1] }, { Points: [], Ids: [] }, { Points: [], Ids: [] }];
  const a = crowd(l, set), b = crowd(l, set, { save: true }); assert.deepEqual([b.fired, b.of('Time')], [a.fired, a.of('Time')]); assert.deepEqual(a.fired, ['Goes In 400']);
  // Without waits and numbers it remembers what it always did, and since when.
  assert.deepEqual(crowd([{ Points: P(0) }], two).memory[0], { sig: (crowd([{ Points: P(0) }], two).memory[0] as { sig: unknown }).sig, m: { n: 2, pairs: [0], since: [100, null] } });
  // What an older version saved: only n and pairs.
  const p = freeze(project({ a: n('hit-zone', { in: vals({ ...two, Points: P(0) }) }) })), one = evaluateFrame(p, registry, visit(), startFrame(), { t: 100, orders: [], pucks: [], touches: [] });
  const old = json(one.state); (old.memory['0/a'] as { m: unknown }).m = { n: 2, pairs: [0] };
  const two2 = evaluateFrame(p, registry, visit(), old, { t: 200, orders: [], pucks: [], touches: [] });
  assert.deepEqual([two2.problems, two2.values['0/a']!.Count, two2.values['0/a']!.Time, two2.inputs.filter(f => f.kind === 'fired')], [[], [1, 0], [0, 0], []]);
  assert.deepEqual(crowd([{ Points: [] }, { Points: [] }], { 'Zone At': [], 'Out After': 1 }).of('Count'), [[], []]);
  const many = crowd([{}, {}], { Points: Array.from({ length: 100 }, () => pt(0, 0)), Ids: Array.from({ length: 100 }, (_, k) => k), 'Zone At': Array.from({ length: 1000 }, () => pt(0, 0)), 'In After': 1, 'Out After': 1 });
  assert.equal((many.of('Time')[1] as number[]).length, 1000); assert.equal((many.of('Count')[1] as number[])[999], 100);
});

// ---- Glide and Keys
test('Glide: starts and stops softly, is there in time at any speed of the images, and says so once', () => {
  const p = (Seconds = 2, Back = 0) => project({ s: n('mono-flop', { in: vals({ Seconds: 60 }) }), m: n('map-range', { in: vals({ 'Out Max': 100 }) }), a: n('glide', { in: vals({ Seconds, 'Seconds Back': Back }) }) }, 's.On > m.Input; m.Output > a.Target'), on = (t: number) => event(t, 0, 's', 'Start'), off = (t: number) => event(t, 0, 's', 'Reset');
  for (const hz of [30, 60, 144]) {
    const r = play(p(), visit(), rate(hz, 5000), { orders: [on(1000)] }), v = r.of('0/a', 'Value') as number[]; assert.equal(v[0], 0); assert.equal(v.at(-1), 100); assert.ok(v.every((x, i) => !i || x >= v[i - 1]!), 'one way only');
    near(v[Math.round(2 * hz) - 1], 50, 4); const step = v.map((x, i) => (i ? x - v[i - 1]! : 0)); assert.ok(Math.max(...step.map((x, i) => (i ? Math.abs(x - step[i - 1]!) : 0))) * hz * hz < 160, 'no jerk');
    const there = r.fired.filter(f => f.pin === 'Arrived').map(f => f.t); assert.equal(there.length, 1); near(there[0], 3000, 1000 / hz + 1);
  }
  // Turned round in the middle: no jump, no sudden stop, a little over at most, and back at 0.
  for (const back of [1200, 1500, 1900, 2300, 2900]) for (const [S, B] of [[2, 1], [2, 0], [1, 8]] as const) {
    const v = play(p(S, B), visit(), rate(120, 12000), { orders: [on(1000), off(back)] }).of('0/a', 'Value') as number[], step = v.map((x, i) => (i ? x - v[i - 1]! : 0));
    assert.equal(v.at(-1), 0, `${back} ${S} ${B}`); assert.ok(Math.max(...v) < 104 && Math.min(...v) > -4, `${back} ${S} ${B}: ${Math.max(...v)}`); assert.ok(Math.max(...step.map((x, i) => (i ? Math.abs(x - step[i - 1]!) : 0))) < 0.12, `${back} ${S} ${B}`);
  }
  assert.deepEqual(out(one('glide', { Target: 7 }), 'Value'), [7], 'it begins where it shall be'); assert.equal(play(p(0), visit(), rate(60, 2000), { orders: [on(1000)] }).last.values['0/a']!.Value, 100);
  const saved = (save: boolean) => play(p(), visit(), rate(60, 1700), { orders: [on(1000)], save }).last.values['0/a']!.Value; assert.equal(saved(true), saved(false));
});
test('Keys: through every value, never over them, lines, steps, a zoom, and what is wrong is said', () => {
  const k = (Position: number, set: In = {}) => now('keys', { Position }, set).Value as number, S = { Places: '0, 1, 2, 5', Values: '3, 10, 10, -4' };
  for (const Between of ['Soft', 'Straight', 'Steps']) [[-9, 3], [0, 3], [1, 10], [2, 10], [5, -4], [99, -4]].forEach(([x, y]) => near(k(x!, { ...S, Between }), y!));
  for (let x = 0; x <= 5; x += 0.05) { const y = k(x, S); assert.ok(y <= 10 + 1e-9 && y >= -4 - 1e-9, `${x}: ${y}`); } near(k(1.5, S), 10); near(k(3.5, { ...S, Between: 'Straight' }), 3); assert.equal(k(1.99, { ...S, Between: 'Steps' }), 10); assert.equal(k(0.99, { ...S, Between: 'Steps' }), 3);
  near(k(0.5, { Places: '0, 1', Values: '1, 10000', Zoom: true, Between: 'Straight' }), 100); near(k(1, { Places: '0, 1', Values: '1, 10000', Zoom: true }), 10000);
  assert.deepEqual(out(fed('keys', { Position: '0, 0.5, 1' }), 'Value')[0], [0, 1, 0]);
  for (const [set, word] of [[{ Places: '0, 1' }, 'Values'], [{ Places: '0, 2, 1' }, 'small to large'], [{ Zoom: true }, 'above 0']] as const) { const r = play(one('keys', {}, set), visit(), [16]); assert.match(JSON.stringify(r.problems), new RegExp(word)); assert.ok(Number.isFinite(r.last.values['0/a']!.Value)); }
  assert.equal(now('keys', {}, { Places: '3', Values: '5' }).Value, 5);
});
// ---- chance
const CHANCE: [string, Record<string, GraphNode>, string, string, string][] = [
  ['Random', { a: n('random', { in: vals({ Count: 3 }) }) }, '', 'Roll', 'Value'], ['RandomItem', { a: n('random-item', { set: { Order: 'Each once' } }), l: n('linear-spread', { in: vals({ Count: 200 }) }) }, 'l.Values > a.List', 'Roll', 'Index'],
  ['Randomizer', { a: n('randomizer'), l: n('linear-spread') }, 'l.Values > a.List', 'Shuffle', 'Index'], ['Wanderer', { a: n('wanderer', { in: vals({ Count: 3 }) }) }, '', 'Reset', 'Value']];
test('chance: the same visit is the same at any speed and after a save; two nodes, two runs, two visits and two starts are not', () => {
  for (const [name, nodes, w, ev, pin] of CHANCE) {
    const p = project(nodes, w), orders = [event(500, 0, 'a', ev), event(503, 0, 'a', ev), event(1400, 0, 'a', ev)], end = (times: number[], v = visit(), save = false, q = p, key = '0/a') => play(q, v, times, { orders, save }).last.values[key]![pin] as number[];
    const first = [end(rate(60, 2000))].flat(), same = (l: number[] | number, why: string) => [l].flat().forEach((x, i) => near(x, first[i]!, 1e-6 * (why ? 1000 : 1)));
    for (const hz of [30, 144]) same(end(rate(hz, 2000)), `${name} ${hz}`); same(end(cuts(random(3), 40, 2000)), name); assert.deepEqual([end(rate(60, 2000), visit(), true)].flat(), first, `${name} after a save`);
    assert.notDeepEqual([end(rate(60, 2000), visit([], { visit: 2 }))].flat(), first, `${name}: another visit`); assert.notDeepEqual([end(rate(60, 2000), visit([], { chance: 5 }))].flat(), first, `${name}: another start`);
    const two = project({ ...nodes, b: nodes.a! }, w && `${w}; l.Values > b.List`); assert.notDeepEqual(play(two, visit(), [16]).last.values['0/b']![pin], play(two, visit(), [16]).last.values['0/a']![pin], `${name}: two nodes`);
    const inner = { ...project({ x: n('block:p'), y: n('block:p') }), blocks: { p: part('p', [], [], nodes, w) } }, r = play(inner, visit([run(1, 'block:p', 'x'), run(2, 'block:p', 'y')]), [16]).last.values; assert.notDeepEqual(r['1/a']![pin], r['2/a']![pin], `${name}: two runs`);
  }
});
const rolls = (use: string, i: In, set: In, count: number, pin: string, ev = 'Roll', more: Record<string, GraphNode> = {}, w = '') => { const t = Array.from({ length: count + 1 }, (_, k) => (k + 1) * 10); return play(project({ a: n(use, { in: vals(i), set }), ...more }, w), visit(), t, { orders: t.slice(1).map(x => event(x - 1, 0, 'a', ev)) }); };
test('Random: evenly spread; Whole reaches both ends; never twice in a row when that is asked; it moves along with From and To', () => {
  const u = rolls('random', {}, {}, 3000, 'Value').of('0/a', 'Value') as number[]; assert.ok(u.every(x => x >= 0 && x < 1)); near(u.reduce((a, b) => a + b) / u.length, 0.5, 0.03);
  const d = rolls('random', { From: 6, To: 1 }, { Whole: true }, 3000, 'Value').of('0/a', 'Value') as number[]; for (let k = 1; k <= 6; k++) near(d.filter(x => x === k).length / d.length, 1 / 6, 0.03); assert.ok(d.some((x, i) => x === d[i - 1]));
  const q = rolls('random', { From: 1, To: 3 }, { Whole: true, 'Allow Duplicates': false }, 1000, 'Value').of('0/a', 'Value') as number[]; assert.ok(q.every((x, i) => x !== q[i - 1])); assert.deepEqual([...new Set(q)].sort(), [1, 2, 3]);
  const l = now('random', { From: 1, To: 3, Count: 500 }, { Whole: true, 'Allow Duplicates': false }).Value as number[]; assert.equal(l.length, 500); assert.ok(l.every((x, i) => x !== l[i - 1]));
  assert.equal(now('random', { From: 2, To: 2 }, { Whole: true, 'Allow Duplicates': false }).Value, 2); assert.equal(now('random', { From: 0.2, To: 0.8 }, { Whole: true }).Value, 0); assert.deepEqual(now('random', { Count: 0 }).Value, []);
  const a = now('random').Value as number, b = now('random', { From: 10, To: 30 }).Value as number; near(b, 10 + a * 20);
  assert.equal(rolls('random', {}, {}, 5, 'Value').fired.length, 5, 'Rolled, and not for the first one'); assert.match(play(one('random', { Count: 20000 }), visit(), [16]).problems[0]!.text, /first 10000/);
});
test('RandomItem: never twice in a row; each once before one comes again; an empty list; a list that changes', () => {
  const list = (Count: number) => ({ l: n('linear-spread', { in: vals({ Count }) }) }), go = (Count: number, Order: string, k: number) => rolls('random-item', {}, { Order }, k, 'Index', 'Roll', list(Count), 'l.Values > a.List');
  const v = go(4, 'Never twice in a row', 1000).of('0/a', 'Index') as number[]; assert.ok(v.every((x, i) => x !== v[i - 1])); for (let k = 0; k < 4; k++) near(v.filter(x => x === k).length / v.length, 0.25, 0.04);
  const r = go(9, 'Each once', 89), e = r.of('0/a', 'Index') as number[]; for (let k = 0; k < 10; k++) assert.equal(new Set(e.slice(k * 9, k * 9 + 9)).size, 9, `round ${k}`); assert.ok(e.every((x, i) => x !== e[i - 1])); assert.equal(r.fired.filter(f => f.pin === 'All Seen').length, 10); assert.deepEqual((r.of('0/a', 'Left') as number[]).slice(0, 10), [8, 7, 6, 5, 4, 3, 2, 1, 0, 8]);
  const big = go(1000, 'Each once', 999); assert.equal(new Set(big.of('0/a', 'Index')).size, 1000); assert.ok(JSON.stringify(big.last.state.memory['0/a']).length < 500);
  assert.ok((go(5, 'Free', 300).of('0/a', 'Index') as number[]).some((x, i, l) => x === l[i - 1])); assert.deepEqual(new Set(go(1, 'Never twice in a row', 5).of('0/a', 'Index')), new Set([0]));
  const none = go(0, 'Each once', 3).last.values['0/a']!; assert.deepEqual([none.Index, none.Value, none.Left], [-1, 0, 0]);
  // From 0 to 5 things and back to 2: one is taken as soon as there is one, and it is always one that is there.
  const grows = project({ s: n('stopwatch'), h: n('modulo', { in: vals({ B: 6 }) }), l: n('linear-spread'), a: n('random-item', { set: { Order: 'Each once' } }) }, 's.Time > h.A; h.Result > l.Count; l.Values > a.List'), g = play(grows, visit(), rate(10, 20000), { orders: rate(3, 20000).map(t => event(t, 0, 'a', 'Roll')) });
  g.frames.forEach(f => { const m = (f.values['0/l']!.Values as Value[]).length, i = f.values['0/a']!.Index as number; assert.ok(m ? i >= 0 && i < m : i === -1, `${i} of ${m}`); }); assert.deepEqual(g.problems, []);
});
test('Randomizer: the same things in another order, that stays until Shuffle; a fixed one is always the same', () => {
  const l = { l: n('linear-spread', { in: vals({ Count: 20 }) }) }, r = rolls('randomizer', {}, {}, 2, 'List', 'Shuffle', l, 'l.Values > a.List'), src = r.last.values['0/l']!.Values as number[], v = r.of('0/a', 'List') as number[][];
  for (const x of v) assert.deepEqual([...x].sort((a, b) => a - b), src); assert.notDeepEqual(v[0], src); assert.notDeepEqual(v[0], v[1]); assert.notDeepEqual(v[1], v[2]); assert.deepEqual((r.last.values['0/a']!.Index as number[]).map(k => src[k]), v[2]);
  const f = (Seed: number, vis: number) => play(project({ a: n('randomizer', { set: { Fixed: true }, in: vals({ Seed }) }), ...l }, 'l.Values > a.List'), visit([], { visit: vis }), [16]).last.values['0/a']!.List; assert.deepEqual(f(3, 1), f(3, 2)); assert.notDeepEqual(f(3, 1), f(4, 1));
  assert.deepEqual(now('randomizer').List, []); assert.deepEqual(play(project({ s: n('stopwatch'), l: n('linear-spread'), a: n('randomizer') }, 's.Time > l.Centre; l.Values > a.List'), visit(), [100, 200]).of('0/a', 'Index').map(x => JSON.stringify(x)).filter((x, i, a) => x !== a[0]), [], 'new values stay in their places');
});
test('Wanderer: soft, inside its width, and goes on from where it is', () => {
  const w = (i: In, times = rate(60, 60000)) => play(one('wanderer', i), visit(), times), v = w({ Centre: 10, Width: 4, Speed: 1 }).of('0/a', 'Value') as number[];
  assert.ok(v.every(x => x >= 8 && x <= 12)); assert.ok(Math.max(...v) > 11.2 && Math.min(...v) < 8.8, 'it uses its width'); assert.ok(v.every((x, i) => !i || Math.abs(x - v[i - 1]!) < 0.15), 'no jump');
  assert.equal(new Set(w({ Speed: 0 }, rate(10, 1000)).of('0/a', 'Value')).size, 1); const l = w({ Count: 20 }, [16]).last.values['0/a']!; assert.equal((l.Value as Value[]).length, 20); assert.equal((l.Points as Value[]).length, 20); assert.equal(new Set(l.Value as number[]).size, 20); assert.deepEqual(w({ Count: 0 }, [16]).last.values['0/a']!.Points, []);
  const p = project({ s: n('lfo', { in: vals({ Speed: 0.5 }) }), a: n('wanderer') }, 's.Wave > a.Speed'), z = play(p, visit(), rate(60, 20000)).of('0/a', 'Value') as number[]; assert.ok(z.every((x, i) => !i || Math.abs(x - z[i - 1]!) < 3), 'another speed is no jump');
});
