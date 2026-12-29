// Runs, wires between graphs, loops, faults, memory: build.md §4 "Runs" and §5.
import test from 'node:test';
import assert from 'node:assert/strict';
import { autumn } from '@artlux/ix-contracts/fixtures';
import type { Machine, NodeDef, Picture, Project, Registry, Value, Visit } from '@artlux/ix-contracts';
import { aside } from '../src/aside.ts';
import { evaluateFrame, registry, startFrame } from '../src/index.ts';
import { at, chan, event, n, near, part, pin, play, project, random, rate, run, shuffle, visit, wires } from './help.ts';

const def = (use: string, more: Partial<NodeDef<any>>): Registry => ({ ...registry, [use]: { use, name: use, category: 'Test', about: '', tags: [], in: [], out: [{ name: 'X', kind: 'number', value: 0 }], update: () => ({ out: { X: 1 } }), ...more } });
const say = (use: string) => ({ use, at: [0, 0] as [number, number] });
const machine = (states: Record<string, { play?: string; inside?: Machine; name?: string }>): Machine => ({ first: Object.keys(states)[0]!, arrows: [], states: Object.fromEntries(Object.entries(states).map(([k, s]) => [k, { name: k, at: [0, 0], ...s }])) });
/** Gives its input X on X, and `k` on K. */
const box = (id: string, k: number) => part(id, [pin('X')], [pin('X'), pin(`Only ${id}`)], { k: n('multiply', { in: { A: { value: k } } }) }, `in.X > out.X; k.Result > out.Only ${id}`);
const autumnVisit = (more: Partial<Visit> = {}): Visit => visit([run(1, 'puck:menu', 'puck', { puck: 1 }), run(2, 'block:stones', 'day', { by: '0/logic' })], { machines: { '0/logic': at('day'), '1/pages': at('m') }, channels: { hour: 6, screen: 1 }, pucks: { 1: { here: true, run: 1, channels: {} } }, ...more });

test('the test project: day, on the right screen, with the light of the hour', () => {
  const r = play(autumn(), autumnVisit(), [100, 6000], { orders: [event(0, 2, 'tl', 'Start')] }), v = r.last.values;
  assert.deepEqual(r.problems, []);
  const picture = { kind: 'film', player: '2/tl/2', file: 'assets/sea.mp4', time: 1000, playing: true };
  assert.deepEqual(v['0/side'], { Picture: picture }); assert.deepEqual(v['0/wall'], { Picture: null });
  near((v['0/strip']!.Colour as { r: number }).r, 0.5, 1e-9);
  assert.deepEqual(v['0/logic'], { '3D Scene': null, Strip: v['2/light']!.Value, Wall: picture, State: 'Day' });
  assert.deepEqual(v['0/table'], { Background: null, '3D Scene': null, 'Puck UI': [{ kind: 'page', run: 1, page: 'Menu' }] });
  assert.deepEqual(v['2/out'], { '3D Scene': null, Strip: v['2/light']!.Value, Wall: picture });
  assert.deepEqual(v['0/day'], { '3D Scene': null, Strip: null, Wall: null }, 'a played block says nothing on its own node');
  const keys = Object.keys(v); for (const [r, g] of [[0, autumn().root], [1, autumn().pucks.menu!.graph], [2, autumn().blocks.stones!.graph]] as const) for (const id in g.nodes) assert.ok(keys.includes(`${r}/${id}`));
});
test('In: a wire, a value, a channel, or nothing, from the graph above', () => {
  const p = project({ k: n('multiply', { in: { A: { value: 5 } } }), a: n('block:b'), b: n('block:b', { in: { X: { value: 6 } } }), c: n('block:b', { in: { X: { channel: 'c' } } }), d: n('block:b') }, 'k.Result > a.X', { blocks: { b: box('b', 1) }, channels: { c: chan({ start: 7 }) } });
  const v = play(p, visit([1, 2, 3, 4].map(i => run(i, 'block:b', 'abcd'[i - 1]!))), [1]).last.values;
  assert.deepEqual([1, 2, 3, 4].map(i => v[`${i}/in`]!.X), [5, 6, 7, null]);
  assert.deepEqual(['a', 'b', 'c', 'd'].map(i => v[`0/${i}`]!.X), [5, 6, 7, null]);
});
test('an Automata gives the deepest block it plays, null for what that one does not have, and the state of its first level', () => {
  const p = project({ x: n('block:x', { in: { X: { value: 1 } } }), y: n('block:y', { in: { X: { value: 2 } } }), au: n('automata', { machine: machine({ s: { name: 'First', play: 'x', inside: machine({ i: { play: 'y' } }) } }) }), au2: n('automata', { machine: machine({ s: {} }) }) }, '', { blocks: { x: box('x', 10), y: box('y', 20) } });
  const m = { '0/au': at('s'), '0/au/s': at('i') }, outer = run(1, 'block:x', 'x', { by: '0/au' });
  assert.deepEqual(play(p, visit([outer, run(2, 'block:y', 'y', { by: '0/au/s' })], { machines: m }), [1]).last.values['0/au'], { X: 2, 'Only x': null, 'Only y': 20, State: 'First' });
  assert.deepEqual(play(p, visit([outer], { machines: m }), [1]).last.values['0/au'], { X: 1, 'Only x': 10, 'Only y': null, State: 'First' });
  // `0/au2` starts with the same letters as `0/au`: another machine
  assert.deepEqual(play(p, visit([run(1, 'block:x', 'x', { by: '0/au2' })], { machines: m }), [1]).last.values['0/au'], { X: null, 'Only x': null, 'Only y': null, State: 'First' });
});
test('two Automata that play the same block have two runs, each with its own film', () => {
  const b = part('b', [], [pin('P', 'picture')], { tl: n('timeline', { in: { 'Film 1': { value: 'f' } } }) }, 'tl.Picture > out.P');
  const p = project({ b: n('block:b'), a1: n('automata', { machine: machine({ s: { play: 'b' } }) }), a2: n('automata', { machine: machine({ s: { play: 'b' } }) }) }, '', { blocks: { b } });
  const v = play(p, visit([run(1, 'block:b', 'b', { by: '0/a1' }), run(2, 'block:b', 'b', { by: '0/a2' })], { machines: { '0/a1': at('s'), '0/a2': at('s') } }), [100], { orders: [event(0, 1, 'tl', 'Start'), event(40, 2, 'tl', 'Start')] }).last.values;
  assert.deepEqual([v['0/a1']!.P, v['0/a2']!.P].map(x => (x as { time: number }).time), [100, 60]);
});
test('a puck node: a list in the order of the pucks, or one value for its puck', () => {
  const m = part('m', [], [pin('Z')], { d: n('dial', { set: { Channel: 'z' } }) }, 'd.Value > out.Z');
  const p = (puck?: 1 | 2) => project({ u: n('puck:m', puck && { puck }), k: n('multiply', { in: { A: { channel: 'z', puck: 2 } } }), q: n('multiply', { in: { A: { channel: 'z' } } }) }, '', { pucks: { m }, channels: { z: chan({ of: 'puck', start: 1 }) } });
  const two = visit([run(5, 'puck:m', 'u', { puck: 2 }), run(6, 'puck:m', 'u', { puck: 1 })], { pucks: { 1: { here: true, run: 6, channels: { z: 11 } }, 2: { here: true, run: 5, channels: { z: 22 } } } });
  const v = play(p(), two, [1]).last.values;
  assert.deepEqual([v['0/u']!.Z, v['0/k']!.Result, v['0/q']!.Result], [[11, 22], 22, 1], 'a channel of no puck is nothing: the default of the pin');
  assert.deepEqual(play(p(), visit(), [1]).last.values['0/u']!.Z, []);
  assert.equal(play(p(2), visit([run(5, 'puck:m', 'u', { puck: 2 })], { pucks: two.pucks }), [1]).last.values['0/u']!.Z, 22);
  assert.equal(play(p(2), visit(), [1]).last.values['0/u']!.Z, null);
  assert.equal(play(p(), visit([], { pucks: { 2: { here: false, run: null, channels: { z: 9 } } } }), [1]).last.values['0/k']!.Result, 1, 'a puck that was lifted');
});
test('this puck is the one of the nearest run above', () => {
  const b = part('b', [], [], { d: n('dial', { set: { Channel: 'z' } }) }), m = part('m', [], [], { b: n('block:b') });
  const p = project({ u: n('puck:m') }, '', { pucks: { m }, blocks: { b }, channels: { z: chan({ of: 'puck' }) } });
  assert.equal(play(p, visit([run(1, 'puck:m', 'u', { puck: 2 }), run(2, 'block:b', 'b', { parent: 1 })], { pucks: { 2: { here: true, run: 1, channels: { z: 4 } } } }), [1]).last.values['2/d']!.Value, 4);
});

test('a puck UI for every puck: a value of each is a list, and their lists are one long list', () => {
  const m = part('m', [], [pin('One', 'number'), pin('All', 'list')], { out: n('out', { in: { One: { value: 5 }, All: { value: ['a', 'b'] } } }) }), p = project({ u: n('puck:m'), k: n('format-text') }, '', { pucks: { m } }), there = (...pucks: (1 | 2)[]) => play(p, visit(pucks.map(k => run(k + 4, 'puck:m', 'u', { puck: k })), { pucks: Object.fromEntries(pucks.map(k => [k, { here: true, run: k + 4, channels: {} }])) as never }), [1]).last.values['0/u']!;
  assert.deepEqual([there(1, 2).One, there(1, 2).All], [[5, 5], ['a', 'b', 'a', 'b']]); assert.deepEqual([there(1).One, there(1).All, there().All], [[5], ['a', 'b'], []]);
});

test('conversions on a wire', () => {
  const kinds = ['number', 'switch', 'colour', 'list', 'text', 'point', 'picture', 'content', 'choice'] as const;
  let got: Record<string, Value> = {};
  const reg = def('t', { in: kinds.map(k => ({ name: k, kind: k })), out: [], update: (_, i) => { got = i; return { out: {} }; } });
  const get = (kind: typeof kinds[number], value: Value) => { const p = project({ c: n('block:c'), t: say('t') }, 'c.V > t.' + kind, { blocks: { c: part('c', [], [pin('V', Array.isArray(value) ? 'list' : typeof value === 'boolean' ? 'switch' : typeof value === 'string' ? 'text' : 'number')], { out: n('out', { in: { V: { value } } }) }) } }); const r = play(p, visit([run(1, 'block:c', 'c')]), [1], { reg }); return [got[kind], r.problems.length]; };
  const grey = (g: number) => ({ r: g, g, b: g });
  const rows: [typeof kinds[number], Value, Value, number][] = [['number', true, 1, 0], ['number', false, 0, 0], ['switch', 0.5, true, 0], ['switch', 0.49, false, 0], ['colour', 0.3, grey(0.3), 0], ['colour', 7, grey(1), 0], ['colour', -1, grey(0), 0], ['list', 3, [3], 0], ['list', [1, 2], [1, 2], 0], ['list', 'a', ['a'], 0],
    ['colour', [0.5], grey(0.5), 0], ['number', [3, 4], 3, 1], ['content', 'a', 'a', 0], ['choice', 'a', 'a', 0], ['number', 'a', null, 1], ['text', 3, null, 1], ['number', [3], 3, 0], ['number', [], null, 0], ['point', 3, null, 1], ['picture', 'a', null, 1], ['colour', ['a'], null, 1], ['number', null, null, 0]];
  for (const [kind, v, want, bad] of rows) assert.deepEqual(get(kind, v), [want, bad], `${JSON.stringify(v)} to ${kind}`);
});
test('a pin that takes many: one, or a list converted item by item', () => {
  const p = (V: Value) => project({ c: n('block:c'), s: n('led-strip') }, 'c.V > s.Colour', { blocks: { c: part('c', [], [pin('V', 'list')], { out: n('out', { in: { V: { value: V } } }) }) } }), get = (V: Value) => { const r = play(p(V), visit([run(1, 'block:c', 'c')]), [1]); return [r.last.values['0/s']!.Colour, r.problems.length]; };
  const grey = (g: number) => ({ r: g, g, b: g });
  assert.deepEqual(get([0.5, null, grey(0.2)]), [[grey(0.5), grey(0), grey(0.2)], 0]); assert.deepEqual(get([]), [[], 0]);
  assert.deepEqual(get([0.5, 'a']), [grey(0), 1]); assert.deepEqual(get([[0.5]]), [grey(0), 1], 'not a list of lists');
  const out = (many: boolean) => play(project({ t: say('t') }), visit(), [1], { reg: def('t', { out: [{ name: 'X', kind: 'number', ...(many && { many }) }], update: () => ({ out: { X: [1, 2] } }) }) }).last.values['0/t']!.X;
  assert.deepEqual([out(true), out(false)], [[1, 2], null], 'the same for an output');
});
test('an input stays within its limits; a constant or a setting of another kind gives the default and a problem', () => {
  const p = project({ a: n('hour-to-value', { in: { Hour: { value: 'noon' } } }), b: n('timeline', { set: { Length: 'long' } }), c: n('damper', { in: { Time: { value: -3 }, Input: { value: 2 } } }) });
  const r = play(p, visit(), [1]);
  assert.equal(r.last.values['0/a']!.Value, 1);
  assert.deepEqual(r.problems.map(x => [x.node, x.part, x.level]), [['a', 'root', 'error'], ['b', 'root', 'error']]);
});

test('a loop: one problem, the last good values, and the others go on', () => {
  const nodes = { a: n('multiply', { in: { A: { value: 3 }, B: { value: 2 } } }), b: n('multiply', { in: { B: { value: 1 } } }), l: n('lfo'), after: n('multiply', { in: { B: { value: 10 } } }) };
  const good = project(nodes, 'a.Result > b.A; b.Result > after.A'), bad = project(nodes, 'a.Result > b.A; b.Result > after.A; b.Result > a.B');
  const s = play(good, visit(), [10]).last.state, r = evaluateFrame(bad, registry, visit(), s, { t: 260, orders: [], pucks: [], touches: [] });
  assert.deepEqual([r.values['0/a']!.Result, r.values['0/b']!.Result, r.values['0/after']!.Result], [6, 6, 60]);
  assert.equal(r.problems.length, 1); assert.match(r.problems[0]!.text, /a, b/);
  near(r.values['0/l']!.Wave, 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.26), 1e-9);
  assert.equal(play(bad, visit(), [10]).last.values['0/a']!.Result, 1, 'never good: the default of the pin');
  const two = play(project({ a: n('multiply'), b: n('multiply'), c: n('multiply') }, 'a.Result > a.A; b.Result > c.A; c.Result > b.A'), visit(), [1]);
  assert.deepEqual(two.problems.map(p => p.node), ['a', 'b'], 'one for each loop');
});
test('a loop goes on from its last good value when it is opened again', () => {
  const nodes = { l: n('lfo', { in: { Speed: { value: 1 } } }), m: n('multiply') }, open = project(nodes, 'l.Wave > m.A'), shut = project(nodes, 'l.Wave > m.A; m.Result > l.Speed');
  let s = play(open, visit(), [200]).last.state; const f = { orders: [], pucks: [], touches: [] };
  const held = evaluateFrame(shut, registry, visit(), s, { t: 300, ...f }); s = held.state;
  assert.equal(held.values['0/l']!.Wave, 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.2));
  near(evaluateFrame(open, registry, visit(), s, { t: 400, ...f }).values['0/l']!.Wave, 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.3), 1e-9);
});
test('a block is one node in a loop, an Automata with all it plays too; what plays inside still ends', () => {
  const b = part('b', [pin('X')], [pin('Y')], { tl: n('timeline', { set: { Length: 50 } }), k: n('multiply', { in: { A: { value: 4 } } }) }, 'in.X > k.B; k.Result > out.Y');
  const block = project({ b: n('block:b'), m: n('multiply') }, 'b.Y > m.A; m.Result > b.X', { blocks: { b } });
  const r = play(block, visit([run(1, 'block:b', 'b')]), [10, 100], { orders: [event(0, 1, 'tl', 'Start')] });
  assert.equal(r.last.problems.length, 1); assert.deepEqual(r.fired.map(f => f.t), [50]);
  const auto = project({ b: n('block:b'), c: n('block:b'), au: n('automata', { machine: machine({ s: { play: 'b' }, z: { inside: machine({ i: { play: 'c' } }) } }) }), m: n('multiply') }, 'au.Y > m.A; m.Result > c.X', { blocks: { b } });
  const q = play(auto, visit([run(1, 'block:b', 'b', { by: '0/au' })], { machines: { '0/au': at('s') } }), [10]);
  assert.equal(q.problems.length, 1); assert.match(q.problems[0]!.text, /au, c, m/);
});
test('FrameDelay makes a loop on purpose', () => {
  const add = def('add', { in: [{ name: 'A', kind: 'number', value: 0 }], update: (_, i) => ({ out: { X: (i.A as number) + 1 } }) });
  const r = play(project({ a: say('add'), d: n('framedelay') }, 'a.X > d.Input; d.Output > a.A'), visit(), [1, 2, 3, 4], { reg: add, save: true });
  assert.deepEqual([r.of('0/a', 'X'), r.problems], [[1, 2, 3, 4], []]);
  const b = part('b', [pin('X')], [pin('Y')], { d: n('framedelay') }, 'in.X > d.Input; d.Output > out.Y');
  assert.deepEqual(play(project({ b: n('block:b'), m: n('multiply') }, 'b.Y > m.A; m.Result > b.X', { blocks: { b } }), visit([run(1, 'block:b', 'b')]), [1, 2]).problems, [], 'from inside a patch too');
});
test('event wires make no loop and carry no value', () => {
  const p = project({ t: n('timeline'), m: n('multiply') }, 't.Finished > t.Start; t.Finished > m.A'), r = play(p, visit(), [1, 99999], { orders: [event(0, 0, 't', 'Start')] });
  assert.deepEqual([r.problems, r.fired.length, r.last.values['0/m']!.Result], [[], 1, 1], 'the step brings Start back, not the graph');
});

test('a node that throws or gives no number keeps its last good value, the others go on', () => {
  const x = { name: 'X', kind: 'number', value: 7 } as const, y = { name: 'Y', kind: 'number', value: 8 } as const;
  for (const bad of [NaN, Infinity, 'a', undefined, 'throw'] as const) {
    const reg = def('t', { out: [x, y], update: ctx => { if (ctx.t !== 2 && ctx.t !== 0) return { out: { X: ctx.t, Y: ctx.t } }; if (bad === 'throw') throw new Error('broken lamp'); return { out: { X: bad as Value, Y: ctx.t } }; } });
    const r = play(project({ t: say('t'), m: n('multiply'), z: n('multiply', { in: { A: { value: 5 } } }) }, 't.X > m.A'), visit(), [0, 1, 2, 3], { reg });
    assert.deepEqual(r.of('0/m', 'Result'), [7, 1, 1, 3]); assert.deepEqual(r.of('0/z', 'Result'), [5, 5, 5, 5]);
    assert.deepEqual(r.of('0/t', 'Y'), bad === 'throw' ? [8, 1, 1, 3] : [0, 1, 2, 3], 'only the bad pin');
    assert.deepEqual(r.frames.map(f => f.problems.length), [1, 0, 1, 0]); assert.equal(r.problems[0]!.node, 't');
  }
  const big = play(project({ m: n('multiply', { in: { A: { value: 1e300 }, B: { value: 1e300 } } }) }), visit(), [1]);
  assert.deepEqual([big.last.values['0/m']!.Result, big.problems.length], [1, 1]);
  const colour = play(project({ t: say('t') }), visit(), [1], { reg: def('t', { out: [{ name: 'X', kind: 'colour' }], update: () => ({ out: { X: { r: NaN, g: 0, b: 0 } } }) }) });
  assert.deepEqual([colour.last.values['0/t']!.X, colour.problems.length], [null, 1]);
});
test('a node that throws keeps what it remembers; bad memory is refused', () => {
  const reg = def('t', { create: () => 0, update: (ctx, _, m) => { if (ctx.t === 3) throw new Error('x'); return { out: { X: m }, memory: ctx.t === 4 ? NaN : m + 1 }; } });
  assert.deepEqual(play(project({ t: say('t') }), visit(), [1, 2, 3, 4, 5], { reg }).of('0/t', 'X'), [0, 1, 1, 2, 2]);
});
test('a node that changes what it receives is stopped, and the document is safe', () => {
  const p = project({ t: { ...say('t'), set: { K: 1 } } }), reg = def('t', { set: [{ name: 'K', kind: 'number' }], update: ctx => { ctx.set.K = 5; return { out: { X: 1 } }; } });
  assert.equal(play(p, visit(), [1], { reg }).problems.length, 1); assert.equal(p.root.nodes.t!.set!.K, 1);
});
test('what the library or the project does not have is a problem, not a crash', () => {
  const p = project({ a: say('artlux/none@9'), b: n('block:gone'), c: say('constructor'), m: n('multiply'), au: n('automata') }, 'a.X > m.A; b.Y > m.B; gone.Z > m.A; m.Result > gone.Z');
  const r = play(p, visit([run(1, 'block:gone', 'b'), run(2, 'block:gone', 'b', { parent: 77 })]), [1]);
  assert.equal(r.last.values['0/m']!.Result, 1); assert.deepEqual(r.problems.map(x => x.node).sort(), ['a', 'b', 'c', undefined]);
  assert.deepEqual(r.last.values['0/au'], { State: null });
});
test('two runs of a block have one problem', () => {
  const b = part('b', [], [], { a: say('artlux/none@9') as never });
  assert.equal(play(project({ x: n('block:b'), y: n('block:b') }, '', { blocks: { b } }), visit([run(1, 'block:b', 'x'), run(2, 'block:b', 'y')]), [1]).problems.length, 1);
});

test('memory belongs to the run: it dies with it, and with start or a new visit', () => {
  const b = part('b', [], [pin('W')], { l: n('lfo') }, 'l.Wave > out.W'), p = project({ b: n('block:b'), l: n('lfo') }, '', { blocks: { b } }), f = { pucks: [], touches: [] };
  const v = visit([run(1, 'block:b', 'b')]), one = play(p, v, [200]).last.state;
  assert.deepEqual(Object.keys(one.memory).sort(), ['0/l', '1/l']);
  const gone = evaluateFrame(p, registry, visit(), one, { t: 300, orders: [{ t: 250, kind: 'stop', run: 1 }], ...f });
  for (const part of [gone.state.memory, gone.state.last, gone.values]) assert.ok(!Object.keys(part).some(k => k.startsWith('1/')));
  near(gone.values['0/l']!.Wave, 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.3), 1e-9);
  const again = visit([run(2, 'block:b', 'b', { since: 250 })], { visit: 2 }); again.runs[0]!.since = 250;
  const next = evaluateFrame(p, registry, again, one, { t: 300, orders: [{ t: 250, kind: 'newVisit' }, { t: 250, kind: 'start', run: 2 }], ...f });
  for (const k of ['0/l', '2/l']) near(next.values[k]!.Wave, 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.05), 1e-9);
  const start = evaluateFrame(p, registry, again, one, { t: 300, orders: [{ t: 250, kind: 'start', run: 0 }], ...f });
  near(start.values['0/l']!.Wave, 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.05), 1e-9);
});
test('a new visit drops the events before it, keeps those after it, and the last good values', () => {
  const p = project({ t: n('timeline', { in: { 'Film 1': { value: 'f' } } }), go: n('button') }, 'go.Pressed > t.Start'), z = { t: 100, pucks: [], touches: [] };
  const s = play(p, visit(), [50]).last.state, get = (orders: Parameters<typeof evaluateFrame>[4]['orders']) => evaluateFrame(p, registry, visit(), s, { ...z, orders }).values['0/t']!.Picture;
  assert.equal(get([event(60, 0, 't', 'Start'), { t: 70, kind: 'newVisit' }]), null);
  assert.notEqual(get([{ t: 70, kind: 'newVisit' }, event(70, 0, 't', 'Start')]), null);
  const reg = def('t', { update: ctx => ({ out: { X: ctx.t === 1 ? 5 : NaN } }) }), q = project({ t: say('t') }), a = play(q, visit(), [1], { reg }).last.state;
  assert.equal(evaluateFrame(q, reg, visit(), a, { ...z, orders: [{ t: 70, kind: 'newVisit' }] }).values['0/t']!.X, 0);
});
test('an event for a run that has ended does nothing', () => assert.deepEqual(play(project({ t: n('timeline'), go: n('button') }, 'go.Pressed > t.Start'), visit(), [5000, 20000], { orders: [event(1, 9, 't', 'Start'), event(1, 0, 'gone', 'Start')] }).fired, []));
test('a new setting builds the node again, unless it is live; a new place or name does not', () => {
  const p = (more: object) => project({ t: n('timeline', { in: { 'Film 1': { value: 'f' } }, set: { Length: 1000 }, ...more }) }), s = play(p({}), visit(), [10], { orders: [event(0, 0, 't', 'Start')] }).last.state;
  const next = (more: object) => evaluateFrame(p(more), registry, visit(), s, { t: 20, orders: [], pucks: [], touches: [] }).values['0/t']!.Picture;
  assert.equal((next({ at: [5, 5], name: 'Film' }) as { time: number }).time, 20); assert.equal((next({ set: { Length: 2000 } }) as { time: number }).time, 20);
  const get = (live: boolean) => { const reg = def('t', { ...(live && { live }), set: [{ name: 'K', kind: 'number', value: 0 }], create: () => 0, update: (_, __, m) => ({ out: { X: m }, memory: m + 1 }) }), q = (K: number) => project({ t: { ...say('t'), set: { K } } }); return evaluateFrame(q(2), reg, visit(), play(q(1), visit(), [1, 2], { reg }).last.state, { t: 3, orders: [], pucks: [], touches: [] }).values['0/t']!.X; };
  assert.deepEqual([get(false), get(true)], [0, 2]);
});

test('chance: the same visit, run, node and count give the same numbers; anything else gives others', () => {
  const reg = def('r', { out: [{ name: 'X', kind: 'list' }], update: ctx => ({ out: { X: [ctx.random(), ctx.random()] } }) }), b = part('b', [], [], { r: say('r') as never });
  const p = project({ r: say('r'), q: say('r'), b: n('block:b') }, '', { blocks: { b } });
  const all = (visitNo: number, save = false) => play(p, visit([run(1, 'block:b', 'b')], { visit: visitNo }), [1, 2, 3], { reg, save }).frames.flatMap(f => ['0/r', '0/q', '1/r'].flatMap(k => f.values[k]!.X as number[]));
  const a = all(1); assert.equal(new Set([...a, ...all(2)]).size, 36); assert.deepEqual(all(1, true), a); assert.ok(a.every(x => x >= 0 && x < 1));
  let sum = 0; const many = def('r', { update: ctx => { for (let i = 0; i < 20000; i++) sum += ctx.random(); return { out: { X: 1 } }; } });
  play(project({ r: say('r') }), visit(), [1], { reg: many }); near(sum / 20000, 0.5, 0.01);
});
test('what a node receives: times, its events at their time, pucks, the puck and the channels', () => {
  const seen: unknown[] = [], reg = def('t', { in: [{ name: 'Go', kind: 'event' }], update: ctx => { seen.push([ctx.t, ctx.dt, ctx.since, ctx.run, ctx.node, ctx.puck, ctx.events, ctx.pucks.length, ctx.channel('c')]); return { out: { X: 1 } }; } });
  const p = project({ u: n('puck:m') }, '', { pucks: { m: part('m', [], [], { t: say('t') as never }) }, channels: { c: chan({ of: 'puck', start: 3 }) } });
  play(p, visit([run(4, 'puck:m', 'u', { puck: 2, since: 40 })], { pucks: { 2: { here: true, run: 4, channels: {} } } }), [100, 130], { reg, orders: [event(90, 4, 't', 'Go'), event(80, 4, 't', 'Go'), event(80, 4, 't', 'Other')], pucks: [{ puck: 2, at: { x: 0, y: 0 }, angle: 0, turned: 0, state: 'here' }] });
  assert.deepEqual(seen, [[100, 60, 40, 4, 't', 2, [{ pin: 'Go', t: 80 }, { pin: 'Go', t: 90 }], 1, 3], [130, 30, 40, 4, 't', 2, [], 1, 3]]);
});
test('writes go out as one input, those of a node in its own order; events around them by time, run and node', () => {
  const reg = def('w', { out: [{ name: 'Go', kind: 'event' }, { name: 'X', kind: 'number' }], update: ctx => ({ out: { X: 0 }, write: [{ channel: 'c', value: 1 }, { channel: 'p', value: 2 }], fire: [{ pin: 'Go' }, { pin: 'Go', t: 7.25, data: 3 }] }) });
  const m = part('m', [], [], { w: say('w') as never }), p = project({ u: n('puck:m'), z: say('w'), b: say('w') }, '', { pucks: { m }, channels: { c: chan(), p: chan({ of: 'puck' }) } });
  const r = play(p, visit([run(10, 'puck:m', 'u', { puck: 1 }), run(2, 'puck:m', 'u', { puck: 2 })], { pucks: { 1: { here: true, run: 10, channels: {} }, 2: { here: true, run: 2, channels: {} } } }), [9], { reg }).last, places = [[0, 'b'], [0, 'z'], [2, 'w'], [10, 'w']] as const;
  const fire = (t: number, data?: number) => places.map(([run, node]) => ({ t, kind: 'fired', run, node, pin: 'Go', ...(data && { data }) }));
  const sent = r.inputs.flatMap(i => i.kind === 'writes' ? [i] : []), key = (w: { author: object }) => JSON.stringify(w.author);
  assert.equal(sent.length, 1); sent[0]!.writes.sort((a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);   // the step puts the nodes in order
  const [zero, ten, two] = [places.slice(0, 2), places.slice(3), places.slice(2, 3)];
  assert.deepEqual(r.inputs, [...fire(7.25, 3), { t: 9, kind: 'writes', writes: [...zero, ...ten, ...two].flatMap(([run, node]) => [{ channel: 'c', value: 1, author: { by: 'node', run, node } }, { channel: 'p', value: 2, ...(run && { puck: run === 2 ? 2 : 1 }), author: { by: 'node', run, node } }]) }, ...fire(9)]);
});

test('a node cannot change what it receives: it is stopped, the others and the caller are safe', () => {
  const p = project({ tl: n('timeline', { in: { 'Film 1': { value: 'f' } } }), z: n('screen'), a: { ...say('t'), in: { L: { channel: 'c' } } } }, 'tl.Picture > a.P; tl.Picture > z.Picture', { channels: { c: chan({ kind: 'list' }), e: chan({ kind: 'list' }) } });
  const change: [string, NodeDef<any>['update']][] = [['list', (_, i) => { (i.L as Value[]).push(0); return { out: {} }; }], ['deep', (_, i) => { ((i.L as Value[])[0] as Value[]).push(0); return { out: {} }; }], ['picture', (_, i) => { (i.P as { file: string }).file = 'x'; return { out: {} }; }], ['input', (_, i) => { i.P = null; return { out: {} }; }],
    ['channel', ctx => { (ctx.channel('e') as Value[]).push(0); return { out: {} }; }], ['memory', (_, __, m) => { m.k++; return { out: {} }; }], ['pucks', ctx => { ctx.pucks.pop(); return { out: {} }; }], ['touches', ctx => { ctx.touches[0]!.x = 9; return { out: {} }; }]];
  for (const [name, update] of change) {   // not through `play`: it freezes for us
    const reg = def('t', { in: [{ name: 'L', kind: 'list' }, { name: 'P', kind: 'picture' }], out: [], create: () => ({ k: 0 }), update }), v = visit([], { channels: { c: [[1]], e: [2] } });
    const r = evaluateFrame(p, reg, v, startFrame(), { t: 5, orders: [event(0, 0, 'tl', 'Start')], pucks: [{ puck: 1, at: { x: 0, y: 0 }, angle: 0, turned: 0, state: 'here' }], touches: [{ id: 1, x: 0, y: 0 }] });
    assert.deepEqual([r.problems.map(x => x.node), [v.channels.c, v.channels.e], (r.values['0/z']!.Picture as { file: string }).file], [['a'], [[[1]], [2]], 'f'], name);
    v.channels.d = 1;   // the visit itself stays the caller's
  }
});
test('events and writes leave only with the memory that goes with them; what was not heard is said', () => {
  const go = (more: object) => def('t', { in: [{ name: 'Up', kind: 'event' }], out: [{ name: 'E', kind: 'event' }, { name: 'X', kind: 'number' }], create: () => ({ done: false }), update: (ctx, _, m) => ({ out: { X: 1 }, memory: { done: true }, fire: m.done ? [] : [{ pin: 'E' }], write: [{ channel: 'c', value: 1 }], ...(ctx.t < 3 && more) }) });
  for (const more of [{ memory: { done: true, x: NaN } }, { memory: { done: new Map() } }, { write: [null] }, { write: [{ channel: 'c', value: NaN }] }, { out: { X: NaN } }, { fire: [{ pin: 'Nope' }] }]) {
    const r = play(project({ t: say('t') }), visit(), [1, 2, 3, 4], { reg: go(more), orders: [event(1, 0, 't', 'Up'), event(4, 0, 't', 'Up')] });
    assert.deepEqual(r.frames.map(f => f.inputs.map(i => i.kind)), [[], [], ['writes', 'fired'], ['writes']], JSON.stringify(more));
    assert.deepEqual(r.frames.map(f => f.problems.some(x => /did not hear Up/.test(x.text))), [true, false, false, false]);
  }
});
test('an event that arrives while the node stands in a loop or throws is reported', () => {
  const loop = project({ t: n('timeline'), s: n('switch') }, 't.Picture > s.In; s.Left > t.Film 1');
  assert.ok(play(loop, visit(), [20], { orders: [event(15, 0, 't', 'Start')] }).problems.some(x => x.node === 't' && /did not hear Start/.test(x.text)));
  const reg = def('t', { in: [{ name: 'Up', kind: 'event' }], update: () => { throw new Error('x'); } });
  assert.deepEqual(play(project({ t: say('t') }), visit(), [20], { reg, orders: [event(15, 0, 't', 'Up'), event(15, 0, 't', 'Other')] }).problems.map(x => x.text), ['t: x', 't: did not hear Up']);
});
test('memory is plain JSON, from the first moment', () => {
  class Thing { k = 1; }
  for (const make of [() => new Map(), () => new Thing(), () => ({ a: [new Set()] }), () => NaN, () => ({ f: () => 1 })]) {
    const r = play(project({ t: say('t') }), visit(), [1], { reg: def('t', { create: make }) }); assert.equal(r.problems.length, 1); assert.deepEqual(r.last.state.memory, {});
  }
});
test('a node added to a run that goes on starts now', () => {
  const f = { orders: [], pucks: [], touches: [] }, wave = (before: Project, save = false) => { let s = play(before, visit(), [100, 5100]).last.state; if (save) s = JSON.parse(JSON.stringify(s)); const p = project({ l: n('lfo') }), a = evaluateFrame(p, registry, visit(), s, { t: 5130, ...f }), b = evaluateFrame(p, registry, visit(), a.state, { t: 5230, ...f }); return [a.values['0/l']!.Wave, b.values['0/l']!.Wave] as number[]; };
  for (const before of [project({ m: n('multiply') }), project({})]) for (const save of [false, true]) { const [a, b] = wave(before, save); assert.equal(a, 0.5); near(b, 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.1), 1e-9); }
  near(play(project({ l: n('lfo') }), visit(), [100]).last.values['0/l']!.Wave, 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.1), 1e-9);   // the first frame of a run
});
test('a node deleted and brought back by Undo goes on; what is remembered of the absent ones is bounded and ends with the run', () => {
  const f = { orders: [], pucks: [], touches: [] }, tl = () => n('timeline', { in: { 'Film 1': { value: 'f' } }, set: { Length: 1000 } }), v = visit([run(1, 'block:b', 'b')]);
  const doc = (nodes: Record<string, ReturnType<typeof n>> | null) => project({ b: n('block:b') }, '', { blocks: nodes ? { b: part('b', [], [], nodes) } : {} });
  const next = (p: Project, state: ReturnType<typeof startFrame>, t: number, w = v) => evaluateFrame(p, registry, w, JSON.parse(JSON.stringify(state)), { t, ...f });
  const s = play(doc({ t: tl(), l: n('lfo') }), v, [100], { orders: [event(0, 1, 't', 'Start')] }).last.state;
  for (const without of [doc({}), doc({ m: n('multiply') }), doc(null)]) {   // also when the whole block was deleted
    let r = next(without, next(without, s, 200).state, 300); r = next(doc({ t: tl(), l: n('lfo') }), r.state, 400);
    assert.equal((r.values['1/t']!.Picture as { time: number }).time, 400); near(r.values['1/l']!.Wave, 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.1), 1e-9);
    assert.deepEqual(next(doc({ t: tl() }), r.state, 1100).inputs.map(i => [i.kind, i.t]), [['fired', 1000]]);
  }
  assert.deepEqual(Object.keys(next(doc({}), s, 200, visit()).state.memory), [], 'the run has ended');
  assert.deepEqual(Object.keys(evaluateFrame(doc({}), registry, v, s, { ...f, t: 200, orders: [{ t: 150, kind: 'start', run: 1 }] }).state.memory), [], 'or begun again');
  let state = startFrame();
  for (let i = 1; i <= 1000; i++) state = evaluateFrame(project({ [`n${i}`]: n('lfo') }), registry, visit(), state, { t: i, ...f }).state;
  const left = Object.keys(state.memory); assert.equal(left.length, 201); assert.ok(left.includes('0/n1000') && left.includes('0/n800') && !left.includes('0/n799'), 'the last ones');
});
test('an event for a node that is no longer there is reported', () => {
  const at = (key: number, node: string) => play(project({ t: n('timeline'), x: say('artlux/none@9') }), visit(), [10], { orders: [event(1, key, node, 'Start')] }).problems.filter(x => /did not hear Start/.test(x.text)).map(x => x.node);
  assert.deepEqual([at(0, 'gone'), at(0, 'x'), at(0, 't'), at(9, 'gone')], [['gone'], ['x'], [], []]);
});
test('a node that fires a great many events', () => {
  const reg = def('t', { out: [{ name: 'E', kind: 'event' }], update: () => ({ out: {}, fire: Array.from({ length: 200000 }, () => ({ pin: 'E' })) }) });
  assert.equal(evaluateFrame(project({ t: say('t') }), reg, visit(), startFrame(), { t: 1, orders: [], pucks: [], touches: [] }).inputs.length, 200000);
});
test('a picture inside itself many times is looked at once', () => {
  const reg = def('t', { in: [{ name: 'P', kind: 'picture' }], out: [{ name: 'X', kind: 'picture' }], update: (_, i) => ({ out: { X: { kind: 'mix', a: i.P as Picture | null, b: i.P as Picture | null, amount: 0.5 } } }) }), nodes: Project['root']['nodes'] = {}, list: string[] = [];
  for (let i = 0; i < 60; i++) { nodes[`n${i}`] = say('t'); if (i) list.push(`n${i - 1}.X > n${i}.P`); }   // 2^60 if it were walked
  assert.deepEqual(evaluateFrame(project(nodes, list.join(';')), reg, visit(), startFrame(), { t: 1, orders: [], pucks: [], touches: [] }).problems, []);
});

const story = (p: Project, v: Visit, save = false) => play(p, v, rate(20, 12000), { save, orders: [event(33.3, 2, 'tl', 'Start')] });
test('the order of keys and wires in the files changes nothing', () => {
  const ref = story(autumn(), autumnVisit()), rnd = random(5);
  for (let i = 0; i < 20; i++) assert.deepEqual(story(shuffle(autumn(), rnd), shuffle(autumnVisit(), rnd)).frames, ref.frames);
  const two = (list: string) => play(project({ a: n('multiply', { in: { A: { value: 1 } } }), b: n('multiply', { in: { A: { value: 2 } } }), m: n('multiply') }, list), visit(), [1]).last.values['0/m']!.Result;
  assert.equal(two('a.Result > m.A; b.Result > m.A'), two('b.Result > m.A; a.Result > m.A'), 'even two wires on one input');
});
test('saved and restored at every frame, the future is the same', () => assert.deepEqual(story(autumn(), autumnVisit(), true).frames, story(autumn(), autumnVisit()).frames));
test('a visit that does not fit the document (just edited) ends, with what it can give', () => {
  const b = part('b', [pin('X')], [pin('X')], {}, 'in.X > out.X'), p = project({ b: n('block:b'), au: n('automata'), m: n('multiply') }, 'au.State > m.A; b.X > b.X', { blocks: { b } });
  for (const v of [visit([run(1, 'block:b', 'b', { by: '0/au' })]), visit([run(1, 'block:b', 'gone')]), visit([run(1, 'block:b', 'b', { parent: 1 })]), visit([run(1, 'block:b', 'm', { by: '9/x' })])]) assert.ok(play(p, v, [1, 2]).last.values['1/out']);
});
test('a chain of 20,000 nodes', () => {
  const nodes: Project['root']['nodes'] = {}, list: string[] = [];
  for (let i = 0; i < 20000; i++) { nodes[`n${i}`] = n('multiply', i ? {} : { in: { A: { value: 3 } } }); if (i) list.push(`n${i - 1}.Result > n${i}.A`); }
  const p = { ...project(nodes), root: { nodes, wires: wires(list.join(';')) } };
  assert.equal(evaluateFrame(p, registry, visit(), startFrame(), { t: 1, orders: [], pucks: [], touches: [] }).values['0/n19999']!.Result, 3);
});
test('fast: the test project with 3 runs', t => {
  const p = autumn(), v = autumnVisit(); let state = startFrame();
  const frame = (i: number) => { state = evaluateFrame(p, registry, v, state, { t: i * 7, orders: [], pucks: [], touches: [] }).state; };
  for (let i = 1; i <= 5000; i++) frame(i);
  let best = Infinity;   // the best of several: the other tests run at the same time
  for (let r = 0; r < 10; r++) { const a = process.hrtime.bigint(); for (let i = 1; i <= 500; i++) frame(5000 + r * 500 + i); best = Math.min(best, Number(process.hrtime.bigint() - a) / 5e8); }
  t.diagnostic(`${(best * 1000).toFixed(1)} µs per frame`); assert.ok(best < (process.env.CI ? 0.5 : 0.1), `${best} ms`);   // the shared computers of CI are slow and busy
});

// ---- several wires on an input that takes many
const TAKES: Registry = { ...registry, ...def('artlux/take@1', { in: [{ name: 'C', kind: 'colour', many: true, value: { r: 0, g: 0, b: 0 } }], out: [{ name: 'Got', kind: 'list' }], update: (_, i) => ({ out: { Got: [i.C!] } }) }), ...def('artlux/give@1', { in: [], out: [{ name: 'V', kind: 'list' }], set: [{ name: 'V', kind: 'list', value: [] }], update: ctx => ({ out: { V: ctx.set.V! } }) }) };
const grey = (v: number) => ({ r: v, g: v, b: v });
test('several wires: one list, laid flat, from the top of the canvas down; nothing leaves no hole; the file does not matter', () => {
  const at = (id: string, x: number, y: number, V: Value) => n('give', { at: [x, y], set: { V } }), nodes = { a: at('a', 0, 90, [0.1, 0.2]), b: at('b', 50, 0, [0.3]), c: at('c', 0, 0, [null, 0.4]), d: at('d', 0, 90, []), t: n('take') };
  const got = (w: string, more = {}) => { const r = play(project({ ...nodes, ...more }, w), visit(), [1], { reg: TAKES }); return [(r.last.values['0/t']!.Got as Value[])[0], r.problems.map(p => p.text)]; };
  const want = [[grey(0.4), grey(0.3), grey(0.1), grey(0.2)], []], list = ['a.V > t.C', 'b.V > t.C', 'c.V > t.C', 'd.V > t.C'];
  assert.deepEqual(got(list.join(';')), want); assert.deepEqual(got([...list, ...list].reverse().join(';')), want);
  assert.deepEqual(got('d.V > t.C; e.V > t.C', { e: at('e', 0, 0, [null]) }), [grey(0), []], 'nothing at all: its default');
  assert.deepEqual(got('a.V > t.C; e.V > t.C', { e: at('e', 0, 0, ['no colour']) }), [[grey(0.1), grey(0.2)], ['t: C cannot use what arrives from e']], 'one that is wrong does not silence the others');
  assert.deepEqual(got('b.V > t.C; b.Gone > t.C; ghost.V > t.C'), [[grey(0.3)], []]);
});
test('two outputs of one node arrive in the order of its pins, and a loop through the second wire is seen', () => {
  const b = part('b', [], [pin('Z'), pin('A')], { out: n('out', { in: { Z: { value: 0.2 }, A: { value: 0.7 } } }) }), p = project({ b: n('block:b'), t: n('take') }, 'b.A > t.C; b.Z > t.C', { blocks: { b } });
  assert.deepEqual((play(p, visit([run(1, 'block:b', 'b')]), [1], { reg: TAKES }).last.values['0/t']!.Got as Value[])[0], [grey(0.2), grey(0.7)]);
  const g = n('group2'), reg: Registry = { ...TAKES, ...def('artlux/group2@1', { in: [{ name: 'C', kind: 'colour', many: true, value: null }], out: [{ name: 'X', kind: 'colour' }], update: () => ({ out: { X: grey(1) } }) }) };
  assert.match(play(project({ a: n('group2', { at: [0, 0] }), g: { ...g, at: [0, 50] } }, 'a.X > g.C; g.X > g.C'), visit(), [1], { reg }).problems.map(x => x.text).join(), /wait for each other: g/);
});
test('what rests is not asked again, and gives what it would have given: a run that goes on is the run that comes out of a file', () => {
  const inner = part('i', [pin('X')], [pin('Y'), pin('Z')], { a: n('add', { in: { B: { value: 1 } } }), d: n('damper'), late: n('framedelay') }, 'in.X > a.A; a.Result > out.Y; a.Result > d.Input; d.Output > late.Input; late.Output > out.Z');
  const outer = part('o', [pin('X')], [pin('Y'), pin('Z')], { i: n('block:i'), m: n('multiply', { in: { B: { value: 3 } } }) }, 'in.X > i.X; i.Y > m.A; m.Result > out.Y; i.Z > out.Z');
  const p = project({ c: n('multiply', { in: { A: { channel: 'c' }, B: { value: 2 } } }), o: n('block:o'), s: n('subtract', { in: { B: { value: 1 } } }) }, 'c.Result > o.X; o.Y > s.A', { blocks: { i: inner, o: outer }, channels: { c: chan() } });
  const v = (t: number) => visit([run(1, 'block:o', 'o'), run(2, 'block:i', 'i', { parent: 1 })], { channels: { c: t < 300 ? 1 : t < 700 ? 5 : 1 } }), go = play(p, v, rate(60, 6000)), file = play(p, v, rate(60, 6000), { save: true });
  go.frames.forEach((f, i) => { assert.deepEqual(f.values, file.frames[i]!.values); assert.deepEqual(f.state, file.frames[i]!.state); });
  assert.equal(go.last.values['0/s']!.Result, 8);
  const [a, b] = play(p, v, rate(60, 20000)).frames.slice(-2); for (const k in b!.values) assert.equal(b!.values[k], a!.values[k], `${k} is the same object: who draws it sees at once that nothing is new`);
});
test('Awake: a block that is off holds all it has, time stands still in it, and it still hears', () => {
  const inside = part('i', [], [pin('N')], { w: n('lfo'), }, 'w.Wave > out.N');
  const b = part('b', [{ ...pin('Awake', 'switch'), value: true }, pin('Go', 'event')], [pin('W'), pin('N'), pin('Count')], { w: n('stopwatch'), i: n('block:i'), c: n('counter') }, 'w.Time > out.W; i.N > out.N; in.start > w.Start; in.Go > c.Up; c.Value > out.Count');
  const p = project({ b: n('block:b', { in: { Awake: { channel: 'on' } } }), x: n('lfo') }, '', { blocks: { b, i: inside }, channels: { on: chan({ kind: 'switch', start: true }) } });
  const v = (t: number) => visit([run(1, 'block:b', 'b'), run(2, 'block:i', 'i', { parent: 1 })], { channels: { on: t <= 1000 || t > 3000 } });
  const orders = [event(1, 1, 'w', 'Start'), event(2000, 1, 'c', 'Up')], times = rate(50, 4000), go = play(p, v, times, { orders }), at = (t: number) => go.frames[times.findIndex(x => x >= t - 1e-6)]!;
  assert.deepEqual(go.problems, []);
  const a = at(1000), late = at(1900), end = at(3000);
  for (const k in a.values) if (!k.startsWith('0/')) { assert.equal(late.values[k], a.values[k], k); assert.deepEqual(late.state.memory[k], a.state.memory[k], k); }
  assert.equal(late.values['0/b'], a.values['0/b']); assert.notDeepEqual(late.values['0/x'], a.values['0/x'], 'what is outside goes on');
  assert.equal(end.values['0/b']!.Count, 1, 'an event is not lost'); assert.equal(end.values['0/b']!.W, a.values['0/b']!.W); assert.deepEqual(end.values['2/w'], a.values['2/w']);
  near(at(4000).values['0/b']!.W, (a.values['0/b']!.W as number) + 1, 0.021);
  assert.deepEqual(Object.keys(at(4000).values).sort(), Object.keys(at(20).values).sort());
  // It begins switched off: once it is worked out, so there is something to hold.
  const off = play(p, visit([run(1, 'block:b', 'b'), run(2, 'block:i', 'i', { parent: 1 })], { channels: { on: false } }), [10, 20, 30]).frames; assert.equal(typeof off[0]!.values['2/w']!.Wave, 'number'); assert.equal(off[2]!.values['2/w'], off[0]!.values['2/w']);
});
test('what is kept beside an object is in no copy, no save and no comparison, also of a frozen one', () => {
  const beside = aside<object, string>(), other = aside<object, number>(), a = { x: 1 }, b = Object.freeze({ x: 1 });
  assert.equal(beside.get(a), undefined); beside.set(a, 'a'); beside.set(b, 'b'); other.set(a, 7); beside.set(a, 'again');
  assert.deepEqual([beside.get(a), beside.get(b), other.get(a), other.get(b)], ['again', 'b', 7, undefined]); assert.equal(beside.get(Object.freeze(a)), 'again');
  assert.equal(beside.get({ ...a }), undefined); assert.equal(beside.get(structuredClone(a)), undefined); assert.equal(JSON.stringify(a), '{"x":1}'); assert.deepEqual(a, b); assert.deepEqual(Reflect.ownKeys(a), ['x']);
});
