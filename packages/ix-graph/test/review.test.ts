// One test for each point of the second review: caches that must know what they hold, and a Timeline at its edges.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Order, Project, Track, Value, Visit } from '@artlux/ix-contracts';
import { drawn, evaluateFrame, nothingDrawn, registry, startFrame } from '../src/index.ts';
import type { DrawnState } from '../src/index.ts';
import { json, n, near, part, pin, play, project, rate, run, visit } from './help.ts';

const give = (o: Record<string, Value>) => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }]));
/** Images one after the other, each with its own project, and what a window on `keys` is told. */
function film(p: (k: number) => Project, count: number, keys: string[], o: { v?: Visit; pucks?: object[]; touches?: object[]; save?: boolean } = {}) {
  let s = startFrame(), d: DrawnState = nothingDrawn();
  return Array.from({ length: count }, (_, k) => {
    const r = evaluateFrame(p(k), registry, o.v ?? visit(), s, { t: (k + 1) * 16, orders: [], pucks: (o.pucks ?? []) as never, touches: (o.touches ?? []) as never }), x = drawn(r.values, { keys }, d, (k + 1) * 16);
    s = o.save ? json(r.state) : r.state; d = x.state;
    return { values: r.values, all: x.all, changed: x.changed.map(c => `${c.run}/${c.node}`), problems: r.problems.map(q => `${q.level}: ${q.text}`) };
  });
}

test('1: another kind of node under the same id, in one edit, begins with nothing of the old one', () => {
  const p = (use: string, fx: string) => project({ x: n(use, { in: give({ A: 3, B: 4 }) }), i: n('noise-fx'), f: n(fx, { in: give({ Strength: 0.5 }) }), m: n('multiply', { in: give({ B: 1 }) }) }, 'i.Picture > f.Picture; x.Result > m.A');
  for (const save of [false, true]) {
    const f = film(k => k < 2 ? p('add', 'glow-fx') : p('subtract', 'blur-fx'), 4, ['0/f'], { save });
    assert.deepEqual(f.map(r => [r.values['0/x']!.Result, r.values['0/m']!.Result, r.all.get('0/f')!.use]), [[7, 7, 'artlux/glow-fx@1'], [7, 7, 'artlux/glow-fx@1'], [-1, -1, 'artlux/blur-fx@1'], [-1, -1, 'artlux/blur-fx@1']]);
  }
  // The same for what stands in a block that is replaced.
  const b = (use: string) => part('b', [], [pin('R')], { x: n(use, { in: give({ A: 3, B: 4 }) }) }, 'x.Result > out.R'), q = (use: string) => project({ k: n('block:b') }, '', { blocks: { b: b(use) } });
  assert.deepEqual(film(k => q(k ? 'subtract' : 'add'), 3, [], { v: visit([run(1, 'block:b', 'k')]) }).map(r => r.values['0/k']!.R), [7, -1, -1]);
});
test('3: settings and inputs of the same name stay apart', () => {
  const p = project({ s: n('shader', { set: { Width: 800, Height: 600, Code: 'uniform float Width; // 3, 0 to 10\nvoid main(){}' } }), t: n('three', { set: { Code: 'real', Pins: JSON.stringify({ inputs: [{ name: 'Code', kind: 'text', value: 'other' }] }) } }) });
  const { all } = film(() => p, 1, ['0/s', '0/t'])[0]!, s = all.get('0/s')!, t = all.get('0/t')!;
  assert.deepEqual([s.in.Width, s.set.Width, t.in.Code, t.set.Code], [3, 800, 'other', 'real']); assert.ok(!('Height' in s.in));
});
test('5: an input that an edit took away is gone for the page too', () => {
  const p = (pins: object[], code: string) => project({ x: n('noise-fx'), t: n('three', { set: { Code: 'x', Pins: JSON.stringify({ inputs: pins }) } }), s: n('shader', { set: { Code: code } }) }, 'x.Picture > t.Film; x.Picture > s.Film');
  const f = film(k => k < 2 ? p([{ name: 'Film', kind: 'picture' }], 'uniform sampler2D Film;\nvoid main(){}') : p([], 'void main(){}'), 4, ['0/t', '0/s']);
  assert.deepEqual(f.map(r => [Object.keys(r.all.get('0/t')!.in), Object.keys(r.all.get('0/s')!.in), r.all.size]), [[['Film'], ['Film'], 3], [['Film'], ['Film'], 3], [[], [], 2], [[], [], 2]]);
});
test('6, 7: nothing moves, so nothing is told again: many uses of a block, pucks, fingers, one value as a list', () => {
  const still = (p: Project, keys: string[], o: Parameters<typeof film>[3] = {}) => { const f = film(() => p, 4, keys, o); assert.ok(f[0]!.changed.length); assert.deepEqual(f.slice(1).map(r => r.changed), [[], [], []]); return f; };
  const b = part('b', [], [pin('E', 'entity' as never)], { a: n('box'), c: n('sphere'), g: n('group-3d') }, 'a.Entity > g.Entities; c.Entity > g.Entities; g.Entity > out.E'), uses = Array.from({ length: 50 }, (_, i) => `b${i}`);
  still(project({ ...Object.fromEntries(uses.map(u => [u, n('block:b')])), r: n('renderer-3d') }, uses.map(u => `${u}.E > r.Scene`).join('; '), { blocks: { b } }), ['0/r'], { v: visit(uses.map((u, i) => run(i + 1, 'block:b', u))) });
  const u = part('u', [], [pin('E', 'entity' as never)], { a: n('box') }, 'a.Entity > out.E');
  const seen = still(project({ u: n('puck:u'), r: n('renderer-3d') }, 'u.E > r.Scene', { pucks: { u } }), ['0/r'], { v: visit([run(1, 'puck:u', 'u', { puck: 1 })], { pucks: { 1: { here: true, run: 1, channels: {} } } as never }), pucks: [{ puck: 1, at: { x: 0, y: 0 }, angle: 0, turned: 0, state: 'here' }] });
  assert.equal(seen[3]!.all.size, 2);
  still(project({ t: n('touches'), p: n('polygon'), r: n('renderer-2d') }, 't.Points > p.Points; p.Layer > r.Layers'), ['0/r'], { touches: [{ id: 1, x: 5, y: 5 }] });
  still(project({ t: n('touches'), p: n('polygon'), r: n('renderer-2d') }, 't.At > p.Points; p.Layer > r.Layers'), ['0/r'], { touches: [{ id: 1, x: 5, y: 5 }] });
});
test('10: more than can be drawn is said where the list is made', () => {
  const of = (use: string, i: Record<string, Value>, out = 'Values') => { const r = play(project({ s: n(use, { in: give(i) }) }), visit(), [1, 2]); return [(r.last.values['0/s']![out] as Value[]).length, r.last.problems.map(p => p.text).join()]; };
  assert.deepEqual(of('grid-spread', { Columns: 200, Rows: 200 }, 'Points'), [10000, 's: it makes the first 10000 of 40000: that is the most']);
  assert.deepEqual(of('linear-spread', { Count: 50000 }), [10000, 's: it makes the first 10000 of 50000: that is the most']);
  assert.match(String(of('random-spread', { Count: 1e9 })[1]), /10000/); assert.match(String(of('circular-spread', { Count: 10001 }, 'Points')[1]), /10000 of 10001/);
  assert.deepEqual([of('grid-spread', { Columns: 200, Rows: 50 }, 'Points'), of('linear-spread', { Count: 10000 }), of('linear-spread', { Count: -5 })], [[10000, ''], [10000, ''], [0, '']]);
});
test('11: copies go into a block, through it and out of it; one value inside takes the first and says so', () => {
  const b = part('b', [pin('X'), pin('C', 'colour')], [pin('T', 'transform'), pin('N'), pin('C', 'colour')], { t: n('transform-3d'), f: n('framedelay'), a: n('add') }, 'in.X > t.Translate X; t.Transform > out.T; in.X > a.A; a.Result > out.N; in.C > out.C');
  const inner = part('o', [pin('X')], [pin('T', 'transform')], { i: n('block:b') }, 'in.X > i.X; i.T > out.T');
  const p = project({ l: n('linear-spread', { in: give({ Count: 5 }) }), k: n('block:b'), o: n('block:o'), x: n('box'), r: n('renderer-3d') }, 'l.Values > k.X; l.Values > o.X; k.T > x.Transform; x.Entity > r.Scene', { blocks: { b, o: inner } });
  const f = film(() => p, 3, ['0/r'], { v: visit([run(1, 'block:b', 'k'), run(2, 'block:o', 'o'), run(3, 'block:b', 'i', { parent: 2 })]) }), last = f[2]!;
  assert.deepEqual([last.all.get('0/x')!.in.Transform, last.values['0/o']!.T, last.values['0/k']!.N].map(v => (v as Value[]).length), [5, 5, 5]); assert.deepEqual(last.problems, []); assert.deepEqual(last.changed, []);
  const one = part('b', [pin('X')], [pin('N')], { d: n('damper') }, 'in.X > d.Input; d.Output > out.N'), q = project({ l: n('linear-spread', { in: give({ Count: 5, Centre: 100, Width: 0 }) }), k: n('block:b') }, 'l.Values > k.X', { blocks: { b: one } });
  assert.match(film(() => q, 1, [], { v: visit([run(1, 'block:b', 'k')]) })[0]!.problems.join(), /^warning: d: Input takes one value: it uses the first of the 5/);
});
test('12: what a scene gave follows new limits, also after a restart', () => {
  const p = (max: number) => project({ t: n('three', { set: { Code: 'x', Pins: JSON.stringify({ outputs: [{ name: 'H', kind: 'number', value: 1, min: 0, max }, { name: 'K', kind: 'number', value: 2 }] }) } }) }), gave = { t: 1, kind: 'gave', run: 0, node: 't', values: { H: 7, K: 8 } } as unknown as Order;
  let s = startFrame(); const f = (max: number, orders: Order[] = []) => { const r = evaluateFrame(p(max), registry, visit(), s, { t: s.t + 16, orders, pucks: [], touches: [] }); s = json(r.state); return [r.values['0/t']!.H, r.values['0/t']!.K]; };
  assert.deepEqual([f(10, [gave]), f(5), f(5), f(10)], [[7, 8], [5, 8], [5, 8], [5, 8]]);
});

// ── the Timeline ──
const pics = (...clips: object[]): Track => ({ id: 'p', name: 'P', kind: 'pictures', clips }) as never, marks = (...t: number[]): Track => ({ id: 'e', name: 'M', kind: 'events', marks: t.map((x, i) => ({ id: `m${i}`, t: x })) }) as never;
const tl = (tracks: Track[], set: object = {}) => project({ t: n('timeline', { set: { Length: 1000, Tracks: JSON.stringify({ inputs: ['A'], tracks }), ...set }, in: give({ A: 'a.mp4' }) }) });
const clip = (id: string, start: number, length: number, more: object = {}) => ({ id, in: 'A', start, length, ...more });
const shown = (v: Value | undefined) => (v as { layers: { opacity: number; picture: { player: string; time: number } }[] } | null)?.layers.filter(l => l.opacity > 0).map(l => `${l.picture.player.split('/')[2]} ${Math.round(l.picture.time)}`).join();
test('2: a last clip that ends a rounding before Length stays, and a cut leaves no hole', () => {
  const cut = 1234.567, L = 3333.333, len = Math.round((L - cut) * 1000) / 1000 - 0.0005, r = play(tl([pics(clip('a', 0, cut - 0.0005), clip('b', cut, len))], { Length: L }), visit(), [cut - 0.0002, cut, L - 1, L, L + 500], { save: true });
  assert.deepEqual(r.frames.map(f => shown(f.values['0/t']!.Picture)), ['b 0', 'b 0', 'b 2098', 'b 2099', 'b 2099']);
  // A real hole before the end stays one.
  assert.equal(play(tl([pics(clip('a', 0, 998))]), visit(), [500, 1000]).last.values['0/t']!.Picture, null);
  assert.equal(shown(play(tl([pics(clip('a', 0, 1000 - 0.0004, { again: true, span: 250 }))]), visit(), [500, 1100]).last.values['0/t']!.Picture), 'a 250');
});
test('4: in a loop no mark is lost or told twice, wherever the images fall', () => {
  for (const Length of [1000, 700.1, 333.3, 1000 / 3]) for (const at of [0, 0.1, Length / 2, Length - 0.1, Length]) for (const hz of [30, 60, 1000 / 33.33, 3000 / Length, 1000 / Length]) {
    const end = Length * 20.5, got = play(tl([marks(at)], { Length, Loop: true }), visit(), rate(hz, end)).fired.filter(f => f.pin === 'M').map(f => f.t);
    assert.equal(got.length, at > Length / 2 ? 20 : 21, `${Length} ${at} ${hz}: ${got.length}`); got.forEach((t, k) => near(t, k * Length + at, 1e-6));
  }
});
test('8: a head that was pulled back before the end has no Finished', () => {
  const hand = (t: number, at: number, playing = false): Order => ({ t, kind: 'head', run: 0, node: 't', at, playing });
  for (const tracks of [[pics(clip('a', 0, 1000)), marks(995)], []]) { const p = tracks.length ? tl(tracks) : tl([], { Tracks: '' }); assert.deepEqual(play(p, visit(), [980, 993, 1010, 1030, 1900], { orders: [hand(1000, 300)] }).fired, []); }
  assert.deepEqual(play(tl([], { Tracks: '' }), visit(), [993, 1010, 1300], { orders: [hand(1009, 800, true)] }).fired.map(f => [f.pin, f.t]), [['Finished', 1210]]);
});
test('14: Loop switched off plays the round to its end; another Length leaves the head where it is in the round', () => {
  const sim = (p: (t: number) => Project, times: number[], save: boolean) => { let s = startFrame(); const fired: [string, number][] = [], pos = times.map(t => { const r = evaluateFrame(p(t), registry, visit(), s, { t, orders: [], pucks: [], touches: [] }); s = save ? json(r.state) : r.state; for (const i of r.inputs) if (i.kind === 'fired') fired.push([i.pin, Math.round(i.t * 1000) / 1000]); return Math.round((r.values['0/t']!.Position as number) * 1e6) / 1e3; }); return { pos, fired }; };
  for (const save of [false, true]) {
    const off = sim(t => tl([marks(0, 500)], { Loop: t < 2300 }), [500, 1000, 2290, 2306, 2322, 2900, 3010, 3500], save);
    assert.deepEqual(off.pos, [500, 0, 290, 306, 322, 900, 1000, 1000]); assert.deepEqual(off.fired, [['M', 0], ['M', 500], ['M', 1000], ['M', 1500], ['M', 2000], ['M', 2500], ['Finished', 3000]]);
    const long = sim(t => tl([marks(0)], { Loop: true, Length: t < 10_000_000 ? 1000 : 1007 }), [9_999_884, 9_999_900, 10_000_000, 10_000_010, 10_000_107, 10_000_120], save); assert.deepEqual(long.pos, [884, 900, 1000, 3, 100, 113]);
    const short = sim(t => tl([], { Loop: true, Length: t < 1900 ? 1000 : 300 }), [1880, 1890, 1900, 2000], save); assert.deepEqual(short.pos, [880, 890, 0, 100]);
    const both = sim(t => tl([], { Loop: t < 1500, Length: t < 1500 ? 1000 : 2000 }), [1490, 1500, 2990, 3000], save); assert.deepEqual([both.pos, both.fired], [[490, 500, 1990, 2000], [['Finished', 3000]]]);
  }
});
