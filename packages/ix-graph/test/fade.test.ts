// Fades of an Automata (build.md §5, "A fade"). The visits are written by hand, as the step would leave them.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { FrameState, GraphNode, Machine, MachineRun, Ms, Order, Picture, Pin, Project, Registry, Run, Value, Visit } from '@artlux/ix-contracts';
import { evaluateFrame, registry, startFrame } from '../src/index.ts';
import { freeze, json, n, near, part, pin, play, project, random, rate, run, visit } from './help.ts';

const PINS: Pin[] = [pin('P', 'picture'), pin('N'), pin('C', 'colour'), pin('At', 'point'), pin('L', 'list'), pin('T', 'text'), pin('S', 'switch')];
const img = (file: string): Picture => ({ kind: 'image', file });
/** One state for each entry, each playing a block that gives these values. */
function doc(states: Record<string, Record<string, Value>>, more: Partial<Machine['states'][string]> = {}): Project {
  const nodes: Record<string, GraphNode> = {}, blocks: Project['blocks'] = {}, machine: Machine = { first: Object.keys(states)[0]!, states: {}, arrows: [] };
  for (const [id, v] of Object.entries(states)) {
    blocks[id] = part(id, [], PINS, { out: n('out', { in: Object.fromEntries(Object.entries(v).map(([k, value]) => [k, { value }])) }) });
    nodes[`k${id}`] = n(`block:${id}`); machine.states[id] = { name: id, at: [0, 0], play: `k${id}`, ...more };
  }
  return project({ ...nodes, au: n('automata', { machine }) }, '', { blocks });
}
/** What happened: at `t` the Automata went to `to`, by an arrow with this fade. */
type Move = { t: Ms; to: string; fade?: Ms };
/** The visit each frame sees: moves up to the frame before (they are made after its values). Each entry is a new run. */
function seen(moves: Move[], times: Ms[]): (t: Ms) => Visit {
  const at = new Map<Ms, Visit>();
  times.forEach((t, i) => {
    const k = moves.findLastIndex(m => m.t <= (i ? times[i - 1]! : moves[0]!.t)), m = moves[k]!, r: MachineRun = { at: m.to, since: m.t, was: {}, ...(m.fade && { fade: m.fade }) };
    at.set(t, visit([run(k + 1, `block:${m.to}`, `k${m.to}`, { by: '0/au', since: m.t })], { machines: { '0/au': r } }));
  });
  return t => at.get(t)!;
}
const show = (p: Project, moves: Move[], times: Ms[], o: { reg?: Registry; save?: boolean; orders?: Order[] } = {}) => play(p, seen(moves, times), times, o);
/** The weight of each source, as the room counts it. */
function weights(p: Value, w = 1, into: Record<string, number> = {}): Record<string, number> {
  const x = p as Picture | null;
  if (x?.kind === 'mix') { weights(x.a, w * (1 - x.amount), into); weights(x.b, w * x.amount, into); } else { const k = !x ? 'black' : x.kind === 'film' ? x.player : x.kind === 'image' ? x.file : x.kind; into[k] = (into[k] ?? 0) + w; }
  return into;
}
const deep = (p: Value): number => { const x = p as Picture | null; return x?.kind === 'mix' ? 1 + Math.max(deep(x.a), deep(x.b)) : 0; };
const close = (a: Record<string, number>, b: Record<string, number>, eps = 1e-9) => { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) near(a[k] ?? 0, b[k] ?? 0, eps); };

const A = { P: img('a'), N: 1, C: { r: 1, g: 0, b: 0 }, At: { x: 0, y: 10 }, L: [0, { r: 0, g: 0, b: 1 }, 'one'], T: 'A', S: false }, B = { P: img('b'), N: 3, C: { r: 0, g: 1, b: 0 }, At: { x: 100, y: 20 }, L: [1, { r: 1, g: 0, b: 1 }, 'two'], T: 'B', S: true };

test('pictures mix, numbers, colours, points and lists go in a straight line, the rest changes at once', () => {
  const r = show(doc({ a: A, b: B }), [{ t: 0, to: 'a' }, { t: 100, to: 'b', fade: 400 }], [50, 100, 200, 300, 499, 500, 600, 700]), f = (i: number) => r.frames[i]!.values['0/au']!;
  assert.deepEqual(f(1), { ...A, State: 'a' }, 'until the change');
  assert.deepEqual(f(3), { P: { kind: 'mix', a: img('a'), b: img('b'), amount: 0.5 }, N: 2, C: { r: 0.5, g: 0.5, b: 0 }, At: { x: 50, y: 15 }, L: [0.5, { r: 0.5, g: 0, b: 1 }, 'two'], T: 'B', S: true, State: 'b' });
  near(f(2).N, 1.5); near((f(4).P as { amount: number }).amount, 0.9975);
  for (const i of [5, 6, 7]) assert.deepEqual(f(i), { ...B, State: 'b' }, 'at the end nothing of it remains');
  assert.deepEqual([...r.frames.keys()].map(i => '0/au' in r.frames[i]!.state.memory), [false, false, true, true, true, true, false, false]); assert.deepEqual(r.problems, []);
});
test('lists of another length and values of another kind change at once', () => {
  const v = (a: Record<string, Value>, b: Record<string, Value>, name: string) => show(doc({ a, b }), [{ t: 0, to: 'a' }, { t: 100, to: 'b', fade: 400 }], [100, 300]).last.values['0/au']![name];
  assert.deepEqual(v({ L: [1, 2] }, { L: [1, 2, 3] }, 'L'), [1, 2, 3]); assert.deepEqual(v({ L: [1, 2] }, { L: [{ x: 1, y: 1 }, 4] }, 'L'), [{ x: 1, y: 1 }, 3]); assert.deepEqual(v({ L: [img('a')] }, { L: [img('b')] }, 'L'), [{ kind: 'mix', a: img('a'), b: img('b'), amount: 0.5 }]);
  assert.equal(v({ N: 1e308 }, { N: -1e308 }, 'N'), 0, 'never infinite');
});
/** One Automata output, wired in different ways. `list`: what follows it. */
const wired = (list: string, more: Record<string, GraphNode> = {}): Project => { const p = doc({ a: {}, b: B }), q = project({ ...p.root.nodes, st: n('led-strip'), mul: n('multiply'), ...more }, list, { blocks: { ...p.blocks, thru: part('thru', [pin('X')], [pin('X')], { s: n('damper') }, 'in.X > out.X'), damp: part('damp', [pin('X')], [], { s: n('damper') }, 'in.X > s.Input') } }); return q; };
test('from nothing to something, and the other way round: black; a number only where it goes to lamps', () => {
  const f = (p: Project, from: string, to: string) => show(p, [{ t: 0, to: from }, { t: 100, to, fade: 400 }], [100, 200]).last.values['0/au']!;
  assert.deepEqual(f(wired(''), 'a', 'b'), { P: { kind: 'mix', a: null, b: img('b'), amount: 0.25 }, N: 3, C: { r: 0, g: 0.25, b: 0 }, At: B.At, L: [1, { r: 0.25, g: 0, b: 0.25 }, 'two'], T: 'B', S: true, State: 'b' });
  assert.deepEqual(f(wired(''), 'b', 'a'), { P: { kind: 'mix', a: img('b'), b: null, amount: 0.25 }, N: null, C: { r: 0, g: 0.75, b: 0 }, At: null, L: [null, { r: 0.75, g: 0, b: 0.75 }, null], T: null, S: null, State: 'a' });
  const thru = { th: n('block:thru') };
  for (const [list, more, lamps] of [['au.N > st.Colour', {}, true], ['au.N > mul.A', {}, false], ['au.N > st.Colour; au.N > mul.A', {}, false], ['au.N > th.X; th.X > st.Colour', thru, true], ['au.N > th.X; th.X > mul.A', thru, false], ['au.N > th.X; th.X > st.Colour; au.N > d.X', { ...thru, d: n('block:damp') }, false], ['au.State > st.Colour', {}, false]] as const) {
    const p = wired(list, more); assert.equal(f(p, 'a', 'b').N, lamps ? 0.75 : 3, list); assert.equal(f(p, 'b', 'a').N, lamps ? 2.25 : null, list);
  }
  const ring = wired('au.N > st.Colour; au.N > r.X', { r: n('block:r') }); ring.blocks.r = part('r', [pin('X')], [], { me: n('block:r') }, 'in.X > me.X'); assert.equal(f(ring, 'a', 'b').N, 0.75, 'a block inside itself (an error of the check) does not hang');
  assert.deepEqual((f(wired('au.L > st.Colour'), 'a', 'b').L as Value[])[0], 0.25, 'in a list');
});
test('a number that leaves a block goes to lamps only if it does at every place where the block stands or is played', () => {
  // The Automata stands in the block w. At the top, w is on its own node, or an Automata plays it.
  const base = doc({ a: {}, b: B }), w = { ...part('w', [], PINS, base.root.nodes, 'au.N > out.N'), id: 'w' }, one: Machine = { first: 's', arrows: [], states: { s: { name: 's', at: [0, 0], play: 'k' } } };
  const f = (list: string, played: boolean) => {
    const p = project({ k: n('block:w'), k2: n('block:w'), st: n('led-strip'), st2: n('led-strip'), mul: n('multiply'), ...(played && { top: n('automata', { machine: one }) }) }, list, { blocks: { ...base.blocks, w } });
    const v = (id: number, to: string, since: number, fade?: number) => visit([run(1, 'block:w', 'k', played ? { by: '0/top' } : {}), run(id, `block:${to}`, `k${to}`, { parent: 1, by: '1/au', since })], { machines: { ...(played && { '0/top': { at: 's', since: 0, was: {} } }), '1/au': { at: to, since, was: {}, ...(fade && { fade }) } } });
    return play(p, t => t <= 100 ? v(2, 'a', 0) : v(3, 'b', 100, 400), [100, 200]).last.values['1/au']!.N;
  };
  assert.deepEqual([f('k.N > st.Colour', false), f('k.N > st.Colour; k2.N > st2.Colour', false), f('k.N > st.Colour; k2.N > mul.A', false), f('k.N > mul.A', false), f('', false)], [0.75, 0.75, 3, 3, 3]);
  assert.deepEqual([f('top.N > st.Colour', true), f('top.N > mul.A', true), f('top.N > st.Colour; k2.N > mul.A', true)], [0.75, 3, 3]);
});
test('a part that stands nowhere in the piece changes nothing', () => {
  const base = doc({ a: {}, b: B }), w = { ...part('w', [], PINS, base.root.nodes, 'au.N > out.N'), id: 'w' }, v = (to: string, since: number, fade?: number) => visit([run(1, 'block:w', 'k'), run(since + 2, `block:${to}`, `k${to}`, { parent: 1, by: '1/au', since })], { machines: { '1/au': { at: to, since, was: {}, ...(fade && { fade }) } } });
  const holder = part('holder', [], [], { k: n('block:w'), mul: n('multiply') }, 'k.N > mul.A');
  const f = (more: Record<string, GraphNode>, unused: Project['blocks']) => play(project({ k: n('block:w'), st: n('led-strip'), ...more }, 'k.N > st.Colour', { blocks: { ...base.blocks, w, ...unused } }), t => t <= 100 ? v('a', 0) : v('b', 100, 400), [100, 200]).last.values['1/au']!.N;
  assert.deepEqual([f({}, {}), f({}, { holder }), f({ h: n('block:holder') }, { holder }), f({ o: n('block:outer') }, { holder, outer: part('outer', [], [], { h: n('block:holder'), me: n('block:outer') }) })], [0.75, 0.75, 3, 3]);
});

/** Each block plays a film of its own; `out` also gives a number that stands still. */
const films = (ids: string[], length = 100000): Project => {
  const nodes: Record<string, GraphNode> = {}, blocks: Project['blocks'] = {}, machine: Machine = { first: ids[0]!, states: {}, arrows: [] };
  ids.forEach((id, i) => { blocks[id] = part(id, [], PINS, { tl: n('timeline', { set: { Length: length }, in: { 'Film 1': { value: `${id}.mp4` } } }), out: n('out', { in: { N: { value: i } } }) }, 'tl.Picture > out.P'); nodes[`k${id}`] = n(`block:${id}`); machine.states[id] = { name: id, at: [0, 0], play: `k${id}` }; });
  return project({ ...nodes, au: n('automata', { machine }) }, '', { blocks });
};
const leaves = (p: Value, l: Picture[] = []): Picture[] => { const x = p as Picture | null; if (x?.kind === 'mix') { leaves(x.a, l); leaves(x.b, l); } else if (x) l.push(x); return l; };

test('a film that fades out plays on, one that had ended stays on its last image; the players do not change', () => {
  const r = show(films(['a', 'b']), [{ t: 0, to: 'a' }, { t: 1000, to: 'b', fade: 500 }], [900, 1010, 1100, 1400, 1520, 1530]), P = (i: number) => r.frames[i]!.values['0/au']!.P!;
  assert.deepEqual(leaves(P(2)), [{ kind: 'film', player: '1/tl/1', file: 'a.mp4', time: 1100, playing: true }, { kind: 'film', player: '2/tl/1', file: 'b.mp4', time: 100, playing: true }]);
  assert.deepEqual(leaves(P(3)).map(x => x.kind === 'film' && x.time), [1400, 400]); assert.equal((P(4) as Picture).kind, 'film');
  const e = show(films(['a', 'b'], 1000), [{ t: 0, to: 'a' }, { t: 1000, to: 'b', fade: 500 }], [900, 1010, 1100, 1400]).last.values['0/au']!.P!;
  assert.deepEqual(leaves(e).map(x => x.kind === 'film' && [x.time, x.playing]), [[1000, false], [400, true]]);
});
test('a film that plays outside and goes through both blocks has one time: that of now', () => {
  const b = (id: string) => part(id, [pin('P', 'picture')], [pin('P', 'picture')], {}, 'in.P > out.P'), machine: Machine = { first: 'a', arrows: [], states: { a: { name: 'a', at: [0, 0], play: 'ka' }, b: { name: 'b', at: [0, 0], play: 'kb' } } };
  const p = project({ tl: n('timeline', { set: { Length: 9000 }, in: { 'Film 1': { value: 'f' } } }), s: n('button'), ka: n('block:a'), kb: n('block:b'), au: n('automata', { machine }) }, 's.Pressed > tl.Start; tl.Picture > ka.P; tl.Picture > kb.P', { blocks: { a: b('a'), b: b('b') } });
  const r = show(p, [{ t: 0, to: 'a' }, { t: 100, to: 'b', fade: 400 }], [100, 200, 300], { orders: [{ t: 10, kind: 'event', run: 0, node: 'tl', pin: 'Start' }, { t: 250, kind: 'event', run: 0, node: 'tl', pin: 'Start' }] });
  assert.deepEqual(leaves(r.last.values['0/au']!.P!).map(x => x.kind === 'film' && x.time), [50, 50], 'it started again during the fade');
});

test('a film on two screens has one time, also when it starts again while its copy fades out', () => {
  const F = [pin('P', 'picture')], p = project({ w: n('block:w'), ka: n('block:a'), kb: n('block:b'), au: n('automata', { machine: { first: 'a', arrows: [], states: { a: { name: 'a', at: [0, 0], play: 'ka' }, b: { name: 'b', at: [0, 0], play: 'kb' }, c: { name: 'c', at: [0, 0], play: 'kb' } } } }) }, 'w.P > ka.P',
    { blocks: { w: part('w', [], F, { tl: n('timeline', { set: { Length: 9000 }, in: { 'Film 1': { value: 'f' } } }) }, 'tl.Picture > out.P'), a: part('a', F, F, {}, 'in.P > out.P'), b: part('b', [], F, { out: n('out', { in: { P: { value: img('b') } } }) }) } });
  const moves = [{ t: 0, to: 'a' }, { t: 100, to: 'b', fade: 400 }, { t: 300, to: 'b', fade: 400 }], times = [100, 200, 300, 400], at = seen(moves, times);
  const v = (t: number) => { const x = json(at(t)); x.runs['90'] = run(90, 'block:w', 'w'); return x; };
  const r = play(p, v, times, { orders: [{ t: 150, kind: 'event', run: 90, node: 'tl', pin: 'Start' }] }), f = (i: number) => leaves(r.frames[i]!.values['0/au']!.P!).flatMap(x => x.kind === 'film' ? [x.time] : []);
  assert.deepEqual([f(1), f(2), f(3)], [[50], [150], [250]]); assert.deepEqual([1, 2, 3].map(i => (r.frames[i]!.values['0/w']!.P as { time: number }).time), [50, 150, 250]);
  // The block that played it ends during a fade inside a fade: its film goes on from where it was.
  const late = [...times, 500], w = seen(moves, late), gone = play(p, t => { const x = json(w(t)); if (t < 500) x.runs['90'] = run(90, 'block:w', 'w'); return x; }, late);
  assert.deepEqual([1, 2, 3, 4].map(i => leaves(gone.frames[i]!.values['0/au']!.P!).flatMap(x => x.kind === 'film' ? [x.time] : [])), [[200], [300], [400], [500]]);
});
test('a change in the middle starts from what is shown; a cut ends it; an Automata that has shown nothing cuts', () => {
  const p = doc({ a: A, b: B, c: { ...A, P: img('c'), N: 11 } }), s = (moves: Move[], times: Ms[]) => show(p, moves, times).last.values['0/au']!;
  const v = s([{ t: 0, to: 'a' }, { t: 100, to: 'b', fade: 400 }, { t: 200, to: 'c', fade: 100 }], [100, 150, 200, 250]);
  close(weights(v.P!), { a: 0.375, b: 0.125, c: 0.5 }); near(v.N, 0.5 * 1.5 + 0.5 * 11);
  assert.deepEqual(s([{ t: 0, to: 'a' }, { t: 100, to: 'b', fade: 400 }, { t: 200, to: 'c' }], [100, 150, 200, 250]).P, img('c'), 'cut');
  close(weights(s([{ t: 0, to: 'a' }, { t: 5, to: 'b', fade: 400 }], [5, 10, 100]).P!), { a: 305 / 400, b: 95 / 400 });
  assert.deepEqual(s([{ t: 5, to: 'b', fade: 400 }], [10]), { ...B, State: 'b' }); assert.deepEqual(s([{ t: 5, to: 'b', fade: 400 }], [10, 50, 200]), { ...B, State: 'b' }, 'and it does not begin later');
  // A new visit: run 0 has the same number, and what it showed is forgotten.
  const w = seen([{ t: 100, to: 'b', fade: 400 }], [100]), first = evaluateFrame(p, registry, seen([{ t: 0, to: 'a' }], [90])(90), startFrame(), { t: 90, orders: [], pucks: [], touches: [] });
  assert.deepEqual(evaluateFrame(p, registry, w(100), first.state, { t: 110, orders: [{ t: 100, kind: 'newVisit' }], pucks: [], touches: [] }).values['0/au'], { ...B, State: 'b' });
});

/** One Automata with the state `o` that holds i, j and q; what each state plays is said at each moment. */
type Now = { runs: [id: number, block: string, by: string, since: Ms][]; at: Record<string, [state: string, since: Ms, fade?: Ms]> };
function levels(l: [until: Ms, now: Now][], times: Ms[], save = false) {
  const p = doc({ a: A, b: B, c: { ...A, P: img('c') } }), st = (name: string) => ({ name, at: [0, 0] as [number, number] }), m = p.root.nodes.au!.machine!;
  m.states.z = st('z'); m.states.o = { ...st('o'), inside: { first: 'i', arrows: [], states: { i: st('i'), j: st('j'), q: st('q') } } };
  const seen = l.map(([until, x]) => [until, visit(x.runs.map(([id, b, by, since]) => run(id, `block:${b}`, `k${b}`, { by, since })), { machines: Object.fromEntries(Object.entries(x.at).map(([k, [at, since, fade]]) => [k, { at, since, was: {}, ...(fade && { fade }) }])) })] as const);
  return play(p, t => seen.find(([until]) => t <= until)![1], times, { save });
}
const mixOf = (p: Value | undefined) => { const w = weights(p!); for (const k in w) w[k] = +w[k]!.toFixed(6); return w; }, O = '0/au', I = '0/au/o';
test('states inside states: at the same moment, the deepest that has a fade; a later change that shows another block counts', () => {
  const amount = (outer: [number, number?], ins: [number, number?]) => (levels([[100, { runs: [[1, 'a', O, 0]], at: { [O]: ['a', 0] } }], [Infinity, { runs: [[2, 'b', I, ins[0]]], at: { [O]: ['o', ...outer], [I]: ['j', ...ins] } }]], [100, 200]).last.values[O]!.P as { amount?: number }).amount;
  assert.equal(amount([100, 400], [100]), 0.25, 'the first state inside comes with its parent'); assert.equal(amount([100, 400], [100, 200]), 0.5); assert.equal(amount([100], [100, 200]), 0.5);
  assert.equal(amount([50, 400], [100, 200]), 0.5); assert.equal(amount([50, 400], [100]), undefined, 'a cut inside, to another block'); assert.equal(amount([100], [100]), undefined);
});
test('a state inside that moves while the same block goes on, or no block, starts no fade and ends none', () => {
  const a: Now = { runs: [[1, 'a', O, 0]], at: { [O]: ['a', 0] } };
  for (const block of [true, false]) for (const inner of [undefined, 100]) {
    const runs: Now['runs'] = block ? [[2, 'b', O, 100]] : [], r = levels([[100, a], [200, { runs, at: { [O]: ['o', 100, 400], [I]: ['i', 100] } }], [Infinity, { runs, at: { [O]: ['o', 100, 400], [I]: ['j', 200, inner] } }]], [100, 200, 300, 480, 500, 510], !inner);
    assert.deepEqual([1, 2, 3, 4].map(i => mixOf(r.frames[i]!.values[O]!.P)[block ? 'b' : 'black']), [0.25, 0.5, 0.95, 1]); assert.deepEqual(r.last.state.memory, {});
  }
  // A moving light beside a state inside that moves with a fade, long after.
  const still = levels([[200, { runs: [[2, 'b', O, 0]], at: { [O]: ['o', 0], [I]: ['i', 0] } }], [Infinity, { runs: [[2, 'b', O, 0]], at: { [O]: ['o', 0], [I]: ['j', 200, 500] } }]], [100, 200, 300]); assert.deepEqual(still.last.values[O], { ...B, State: 'o' }); assert.deepEqual(still.last.state.memory, { [O]: { sig: '', m: { run: 2, heard: 200 } } }, 'no fade');
  // The state that moves at the very moment the block starts, with its own fade: the block is that of the outer one.
  assert.deepEqual(mixOf(levels([[100, a], [Infinity, { runs: [[2, 'b', O, 100]], at: { [O]: ['o', 100, 400], [I]: ['j', 100, 100] } }]], [100, 200]).last.values[O]!.P), { a: 0.75, b: 0.25 });
});
test('an Automata taken away in a fade and brought back by Undo begins again, without the old fade', () => {
  const p = doc({ a: A, z: {} }), without = json(p); delete without.root.nodes.au;
  const at = (id: string, runs: Now['runs'], since: Ms, fade?: Ms) => visit(runs.map(([i, b, by]) => run(i, `block:${b}`, `k${b}`, { by, since })), { machines: { [O]: { at: id, since, was: {}, ...(fade && { fade }) } } });
  delete p.root.nodes.au!.machine!.states.z!.play;
  let s = startFrame(); const go = (q: Project, v: Visit, t: Ms) => { const r = evaluateFrame(q, registry, v, s, { t, orders: [], pucks: [], touches: [] }); s = r.state; return r.values[O]?.P; };
  go(p, at('a', [[1, 'a', O, 0]], 0), 100); assert.deepEqual(mixOf(go(p, at('z', [], 100, 1000), 200)), { a: 0.9, black: 0.1 });
  go(without, visit([]), 300); assert.equal(go(p, at('z', [], 300), 400), null); assert.equal(go(p, at('z', [], 300), 500), null);
});
test('the block around, seen again by a cut, does not fade a second time while the time of its own fade still runs', () => {
  const a: Now = { runs: [[1, 'a', O, 0]], at: { [O]: ['a', 0] } }, o: Now['at'][string] = ['o', 100, 5000];
  for (const save of [false, true]) { const r = levels([[100, a], [200, { runs: [[2, 'b', O, 100], [3, 'c', I, 200]], at: { [O]: o, [I]: ['j', 200] } }], [Infinity, { runs: [[2, 'b', O, 100]], at: { [O]: o, [I]: ['q', 300] } }]], [100, 200, 300, 400, 500, 600], save); for (const i of [3, 4, 5]) { assert.deepEqual(r.frames[i]!.values[O]!.P, img('b'), `${i}`); assert.deepEqual(r.frames[i]!.state.memory, { [O]: { sig: '', m: { run: 2, heard: i * 100 } } }, `${i}`); } }
});
test('the same block entered again is a change; one started again by an edit is a cut', () => {
  const r = (since: Ms) => mixOf(levels([[100, { runs: [[1, 'a', O, 0]], at: { [O]: ['a', 0] } }], [200, { runs: [[2, 'b', O, 100]], at: { [O]: ['b', 100, 400] } }], [Infinity, { runs: [[3, 'c', O, 200]], at: { [O]: ['c', since, 400] } }]], [100, 200, 300]).last.values[O]!.P);
  assert.deepEqual(r(200), { a: 0.5625, b: 0.1875, c: 0.25 }); assert.deepEqual(r(100), { c: 1 });
  const p = films(['a']), s = show(p, [{ t: 0, to: 'a' }, { t: 1000, to: 'a', fade: 500 }], [900, 1010, 1250]).last.values[O]!.P; assert.deepEqual(weights(s!), { '1/tl/1': 0.5, '2/tl/1': 0.5 });
});
test('a block inside ends and the one around it, which went on, is seen again: a change', () => {
  for (const fade of [400, undefined]) for (const save of [false, true]) {
    const r = levels([[100, { runs: [[1, 'a', O, 0]], at: { [O]: ['o', 0], [I]: ['i', 0] } }], [300, { runs: [[1, 'a', O, 0], [2, 'b', I, 100]], at: { [O]: ['o', 0], [I]: ['j', 100, 100] } }], [Infinity, { runs: [[1, 'a', O, 0]], at: { [O]: ['o', 0], [I]: ['q', 300, fade] } }]], [100, 150, 300, 400, 690, 710, 720], save);
    assert.deepEqual([1, 2, 3, 4, 5].map(i => mixOf(r.frames[i]!.values[O]!.P).b ?? 0), fade ? [0.5, 1, 0.75, 0.025, 0] : [0.5, 1, 0, 0, 0]); assert.deepEqual(r.last.state.memory, {});
  }
});
test('an edit that takes away what is shown cuts, however long the fade of the last move left', () => {
  const a: Now = { runs: [[1, 'a', O, 0]], at: { [O]: ['a', 0] } }, o: Now['at'][string] = ['o', 100, 60000];
  for (const save of [false, true]) for (const fade of [undefined, 60000]) {
    // The states inside are deleted; then the block of the state itself.
    const inside = levels([[100, a], [5000, { runs: [[2, 'b', O, 100], [3, 'c', I, 1000]], at: { [O]: o, [I]: ['j', 1000, fade] } }], [Infinity, { runs: [[2, 'b', O, 100]], at: { [O]: o } }]], [100, 200, 1000, 4000, 5000, 6000, 7000], save);
    const block = levels([[100, a], [5000, { runs: [[2, 'b', O, 100]], at: { [O]: o } }], [Infinity, { runs: [], at: { [O]: o } }]], [100, 200, 1000, 4000, 5000, 6000, 7000], save);
    // A state inside has moved unseen, just before.
    const unseen = levels([[4000, { runs: [[2, 'b', O, 100]], at: { [O]: ['o', 100], [I]: ['i', 100] } }], [5000, { runs: [[2, 'b', O, 100]], at: { [O]: ['o', 100], [I]: ['j', 3900, 60000] } }], [Infinity, { runs: [], at: { [O]: ['o', 100], [I]: ['j', 3900, 60000] } }]], [100, 200, 1000, 4000, 5000, 6000, 7000], save);
    for (const i of [5, 6]) assert.equal(unseen.frames[i]!.values[O]!.P, null);
    // The outer state has no block, only the one inside, which came with a cut.
    const only = levels([[100, a], [900, { runs: [], at: { [O]: o, [I]: ['i', 100] } }], [5000, { runs: [[3, 'c', I, 900]], at: { [O]: o, [I]: ['j', 900] } }], [Infinity, { runs: [], at: { [O]: o } }]], [100, 200, 1000, 4000, 5000, 6000, 7000], save);
    for (const i of [5, 6]) assert.equal(only.frames[i]!.values[O]!.P, null);
    for (const i of [5, 6]) { assert.deepEqual(inside.frames[i]!.values[O]!.P, img('b')); assert.equal(block.frames[i]!.values[O]!.P, null); }
  }
  // A hand that comes late counts from the last frame, whose moves have been seen: still a move.
  assert.deepEqual(mixOf(levels([[200, { runs: [[1, 'a', O, 0]], at: { [O]: ['a', 100, 1000] } }], [Infinity, { runs: [], at: { [O]: ['z', 100, 1000] } }]], [100, 200, 300]).last.values[O]!.P), { a: 0.8, black: 0.2 });
});

/** The whole history, counted another way: a list of weights, faded at each change. */
function oracle(moves: Move[], t: Ms): Record<string, number> {
  let w: Record<string, number> = { [moves[0]!.to]: 1 }, from: Record<string, number> = w, last = moves[0]!;
  const at = (x: Ms) => { const k = last.fade ? Math.min(1, (x - last.t) / last.fade) : 1, o: Record<string, number> = {}; for (const i in from) o[i] = from[i]! * (1 - k); o[last.to] = (o[last.to] ?? 0) + k; return o; };
  for (const m of moves.slice(1)) if (m.t <= t) { w = at(m.t); from = w; last = m; }
  return at(t);
}
test('random changes: the mix is the one counted by hand, at any number of images per second, saved or not', () => {
  for (let seed = 1; seed <= 150; seed++) {
    const r = random(seed), ids = ['a', 'b', 'c', 'd'], p = doc(Object.fromEntries(ids.map((id, i) => [id, { P: img(id), N: i * i }]))), moves: Move[] = [{ t: 0, to: 'a' }];
    // Further apart than one image at 30 per second: of two changes between two images, the first is never seen.
    for (let t = 0; t < 1500;) { t += 40 + r() * 300; moves.push({ t, to: ids[Math.floor(r() * 4)]!, ...(r() < 0.85 && { fade: 50 + r() * 900 }) }); }
    // The same moments in all, so they can be compared: each 100 ms, and enough after a change for it to be heard.
    const all = [30, 60, 144].map(hz => { const times = [...new Set([...rate(hz, 2500), ...Array.from({ length: 25 }, (_, i) => (i + 1) * 100)])].sort((a, b) => a - b), s = show(p, moves, times, { save: hz === 60 }); return new Map(times.map((t, i) => [t, [s.frames[i]!.values['0/au']!, i ? times[i - 1]! : 0] as const])); });
    for (let t = 100; t <= 2500; t += 100) for (const m of all) {
      const [v, before] = m.get(t)!, heard = moves.filter(x => x.t <= before), want = oracle(heard, t);
      close(weights(v.P!), want, 1 / 512 + 1e-9); near(v.N, Object.entries(want).reduce((s, [id, w]) => s + w * ids.indexOf(id) ** 2, 0), 1e-6);
      assert.ok(deep(v.P!) <= 3, `depth ${deep(v.P!)}`);
    }
  }
});
test('hundreds of changes in fades that never end: bounded, and no jump', () => {
  const ids = ['a', 'b'];
  for (const [gap, fade] of [[20, 500], [80, 500], [150, 2000], [200, 2000], [20, 2000], [100, 60000]] as const) {
    const moves: Move[] = [{ t: 0, to: 'a' }, ...Array.from({ length: 200 }, (_, i) => ({ t: (i + 1) * gap, to: ids[(i + 1) % 2]!, fade }))], times = Array.from({ length: 200 * gap / 10 }, (_, i) => (i + 1) * 10), r = show(films(ids), moves, times);
    let was: Record<string, number> = {}, most = 0;
    for (const f of r.frames) {
      const P = f.values['0/au']!.P!, w = weights(P); assert.ok(deep(P) <= 5, `depth ${deep(P)}`); most = Math.max(most, Object.keys(w).length); near(Object.values(w).reduce((a, b) => a + b, 0), 1);
      // One image is 10 ms of a fade, and at a change up to one more. The eighth source, 1/8 at most, leaves in 100 ms; a tap before that takes the rest of it.
      for (const k of new Set([...Object.keys(w), ...Object.keys(was)])) if (f !== r.frames[0]) assert.ok(Math.abs((w[k] ?? 0) - (was[k] ?? 0)) <= 20 / fade + 0.0175, `${k}: ${was[k]} > ${w[k]}`);
      was = w;
    }
    assert.ok(most <= 9 && (fade !== 2000 || most === 9), `${most} sources`); assert.ok(JSON.stringify(r.last.state.memory).length < 10000);
  }
});
test('a picture in a list, also in a list inside it, fades like a picture alone', () => {
  const ids = Array.from({ length: 12 }, (_, i) => `i${i}`), p = doc(Object.fromEntries(ids.map(id => [id, { P: img(id), L: [img(id), 1, [img(id)]] }]))), moves: Move[] = [{ t: 0, to: 'i0' }, ...Array.from({ length: 40 }, (_, i) => ({ t: (i + 1) * 140, to: ids[(i + 1) % 12]!, fade: 1500 }))];
  let most = 0;
  for (const save of [false, true]) for (const f of show(p, moves, rate(50, 5000), { save }).frames) { const v = f.values['0/au']!, l = v.L as Value[]; most = Math.max(most, Object.keys(weights(v.P!)).length); assert.deepEqual(l[0], v.P); assert.deepEqual((l[2] as Value[])[0], v.P); }
  assert.equal(most, 9);
});
test('a fade inside a fade: all three films go on, each by the time that passed', () => {
  const r = show(films(['a', 'b', 'c']), [{ t: 0, to: 'a' }, { t: 1000, to: 'b', fade: 500 }, { t: 1200, to: 'c', fade: 700 }], [900, 1010, 1100, 1210, 1300, 1450, 1800]);
  for (const [i, t] of [[4, 1300], [5, 1450], [6, 1800]] as const) assert.deepEqual(leaves(r.frames[i]!.values['0/au']!.P!).map(x => x.kind === 'film' && [x.file, x.time]), [['a.mp4', t], ['b.mp4', t - 1000], ['c.mp4', t - 1200]]);
});
test('saved in the middle of a fade inside a fade, the future is the same', () => {
  const moves = [{ t: 0, to: 'a' }, { t: 1000, to: 'b', fade: 500 }, { t: 1200, to: 'c', fade: 700 }], a = show(films(['a', 'b', 'c']), moves, rate(60, 2500)), b = show(films(['a', 'b', 'c']), moves, rate(60, 2500), { save: true });
  assert.deepEqual(b.frames, a.frames);
  // One and the same constant picture on both sides is no mix, also when a file has made two objects of it.
  const p = doc({ a: { P: { kind: 'fill', colour: { r: 1, g: 0, b: 0 } }, L: [img('x'), 1] } }), again = [{ t: 0, to: 'a' }, { t: 100, to: 'a', fade: 100 }]; for (const save of [false, true]) assert.deepEqual(show(p, again, [50, 100, 150], { save }).last.values['0/au']!.P, { kind: 'fill', colour: { r: 1, g: 0, b: 0 } });
});
test('a picture that holds itself 2^60 times can fade', () => {
  let P: Picture = img('a'); for (let i = 0; i < 60; i++) P = { kind: 'mix', a: P, b: P, amount: 0.5 };
  const reg: Registry = { ...registry, 'artlux/t@1': { use: 'artlux/t@1', name: 't', category: '', about: '', tags: [], in: [], out: [{ name: 'X', kind: 'picture' }], update: () => ({ out: { X: P } }) } };
  const p = project({ ka: n('block:a'), kb: n('block:b'), au: n('automata', { machine: { first: 'a', arrows: [], states: { a: { name: 'a', at: [0, 0], play: 'ka' }, b: { name: 'b', at: [0, 0], play: 'kb' } } } }) }, '', { blocks: { a: part('a', [], [pin('P', 'picture')], { t: n('t') }, 't.X > out.P'), b: part('b', [], [pin('P', 'picture')], { out: n('out', { in: { P: { value: img('b') } } }) }) } });
  let s: FrameState = startFrame(); const v = seen([{ t: 0, to: 'a' }, { t: 100, to: 'b', fade: 100 }], [100, 150]);
  for (const t of [100, 150]) { const f = evaluateFrame(p, reg, freeze(v(t)), s, { t, orders: [], pucks: [], touches: [] }); s = f.state; if (t === 150) close(weights(f.values['0/au']!.P!), { a: 0.5, b: 0.5 }); }
});
test('nested fades of blocks inside blocks: the inner Automata goes on by itself', () => {
  const inner: Machine = { first: 'a', arrows: [], states: { a: { name: 'a', at: [0, 0], play: 'ka' }, b: { name: 'b', at: [0, 0], play: 'kb' } } }, base = doc({ a: { P: img('a') }, b: { P: img('b') }, c: { P: img('c') } });
  const p = project({ kw: n('block:w'), kc: n('block:c'), au: n('automata', { machine: { first: 'c', arrows: [], states: { c: { name: 'c', at: [0, 0], play: 'kc' }, w: { name: 'w', at: [0, 0], play: 'kw' } } } }) }, '', { blocks: { ...base.blocks, w: part('w', [], PINS, { ka: n('block:a'), kb: n('block:b'), in2: n('automata', { machine: inner }) }, 'in2.P > out.P') } });
  const R: Run[] = [run(2, 'block:w', 'kw', { by: '0/au', since: 100 })], one = visit([run(1, 'block:c', 'kc', { by: '0/au' })], { machines: { '0/au': { at: 'c', since: 0, was: {} } } });
  const two = visit([...R, run(3, 'block:a', 'ka', { parent: 2, by: '2/in2', since: 100 })], { machines: { '0/au': { at: 'w', since: 100, fade: 400, was: {} }, '2/in2': { at: 'a', since: 100, was: {} } } });
  const three = visit([...R, run(4, 'block:b', 'kb', { parent: 2, by: '2/in2', since: 200 })], { machines: { '0/au': { at: 'w', since: 100, fade: 400, was: {} }, '2/in2': { at: 'b', since: 200, fade: 200, was: {} } } });
  close(weights(play(p, t => t <= 100 ? one : t <= 200 ? two : three, [100, 200, 300]).last.values['0/au']!.P!), { c: 0.5, a: 0.25, b: 0.25 });
});
test('no fade: nothing is remembered, and a broken one in a save is no fade', () => {
  for (const fade of [undefined, 0, -5, null, 'x', NaN]) {
    const p = doc({ a: A, b: B }), moves = [{ t: 0, to: 'a' }, { t: 100, to: 'b', fade: fade as number }], times = [50, 100, 150, 200], w = seen(moves, times);
    const v = (t: number) => { const x = json(w(t)); if (t > 100) x.machines['0/au']!.fade = fade as number; return x; };
    const r = play(p, v, times); assert.deepEqual(r.last.values['0/au'], { ...B, State: 'b' }); assert.deepEqual(r.last.state.memory, {});
  }
});

// ---- a picture that is placed (Transform of a film)
const placed = (picture: Picture, x = 0): Picture => ({ kind: 'placed', picture, transform: { kind: 'transform', m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1] } });
const reel = (time: number, player = '9/tl/1'): Picture => ({ kind: 'film', player, file: 'f', time, playing: true });
test('a placed film goes on while it fades out, also in a mix, and one that stands still does not', () => {
  const at = (P: Value) => (show(doc({ a: { P }, b: { P: img('b') } }), [{ t: 0, to: 'a' }, { t: 100, to: 'b', fade: 400 }], [100, 200, 300]).last.values['0/au']!.P as { a: Picture }).a;
  assert.deepEqual(at(placed(reel(50), 7)), placed(reel(250), 7)); assert.deepEqual(at(placed(placed(reel(50)), 7)), placed(placed(reel(250)), 7));
  const still = { ...reel(50), playing: false } as Picture; assert.deepEqual(at(placed(still)), placed(still));
  assert.deepEqual(at(placed({ kind: 'mix', a: img('x'), b: reel(50), amount: 0.5 })), placed({ kind: 'mix', a: img('x'), b: reel(250), amount: 0.5 }));
});
test('a change in the middle of a fade: each placed picture is a source of its own, by its place and what it shows; none is taken for black', () => {
  const half = (b: Picture): Picture => ({ kind: 'mix', a: img('x'), b, amount: 0.5 }), all = [placed(img('p')), placed(img('p'), 5), placed(img('q')), placed(half(img('q'))), placed(half(img('r'))), img('z')];      // the last one so that all the others have been summed up together
  const states = Object.fromEntries(all.map((P, i) => [`s${i}`, { P: P as Value }])), moves = all.map((_, i): Move => ({ t: i * 100, to: `s${i}`, ...(i && { fade: 400 }) }));
  const ends = (p: Picture | null, w = 1, into = new Map<string, number>()): Map<string, number> => { if (p?.kind === 'mix') { ends(p.a, w * (1 - p.amount), into); ends(p.b, w * p.amount, into); } else into.set(JSON.stringify(p), (into.get(JSON.stringify(p)) ?? 0) + w); return into; };
  const r = show(doc(states), moves, [0, 100, 200, 300, 400, 500, 600]), now = ends(r.last.values['0/au']!.P as Picture); assert.deepEqual(r.problems, []);
  // Each fade goes a quarter of its way before the next one starts.
  const want = [0.75 ** 5, 0.25 * 0.75 ** 4, 0.25 * 0.75 ** 3, 0.25 * 0.75 ** 2, 0.25 * 0.75, 0.25]; all.forEach((p, i) => near(now.get(JSON.stringify(p)), want[i]!, 1e-9)); assert.equal(now.size, 6);
  // The same one again counts once.
  const back = ends(show(doc(states), [{ t: 0, to: 's0' }, { t: 100, to: 's1', fade: 400 }, { t: 200, to: 's0', fade: 400 }, { t: 300, to: 's2', fade: 400 }], [0, 100, 200, 300, 400]).last.values['0/au']!.P as Picture); assert.equal(back.size, 3);
});
test('a placed picture that holds the same one 2^40 times does not hang', () => {
  let p = img('x'); for (let i = 0; i < 40; i++) p = { kind: 'mix', a: p, b: p, amount: 0.5 };
  const reg: Registry = { ...registry, 'artlux/t@1': { use: 'artlux/t@1', name: 'T', category: 'x', about: '', tags: [], in: [], out: [{ name: 'P', kind: 'picture', value: null }], update: () => ({ out: { P: placed(p) as Value } }) } };
  const q = doc({ a: {}, b: { P: img('b') } }); q.blocks.a = part('a', [], PINS, { x: n('t') }, 'x.P > out.P');
  // Not with `play`: that writes each image as JSON.
  const from = (moves: Move[], times: Ms[]): Value => {
    const v = seen(moves, times); let s: FrameState = startFrame(), P: Value = null;
    for (const t of times) { const r = evaluateFrame(q, reg, v(t), s, { t, orders: [], pucks: [], touches: [] }); s = r.state; P = r.values['0/au']!.P!; }
    return (P as { a: Value }).a;
  };
  assert.deepEqual(from([{ t: 0, to: 'a' }, { t: 100, to: 'b', fade: 400 }], [50, 100, 200, 300]), placed(img('x')), 'shown alone');
  assert.deepEqual(from([{ t: 0, to: 'b' }, { t: 100, to: 'a', fade: 400 }, { t: 200, to: 'b', fade: 400 }], [50, 100, 200, 300]), { kind: 'mix', a: img('b'), b: placed(img('x')), amount: 0.25 }, 'in the middle of a fade');
});

test('a number that goes to lamps beside another wire still fades from black', () => {
  const p = doc({ a: {}, b: B }), q = project({ ...p.root.nodes, st: n('led-strip'), other: n('lfo', { at: [0, -100] }) }, 'other.Wave > st.Colour; au.N > st.Colour', { blocks: p.blocks });
  assert.equal(show(q, [{ t: 0, to: 'a' }, { t: 100, to: 'b', fade: 400 }], [100, 200]).last.values['0/au']!.N, 0.75);
});
